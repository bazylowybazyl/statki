"""Gładkie krzywe i powierzchnie okrętu oraz poszycie z płyt biegnących wzdłuż linii opływu.

Powierzchnia to funkcja f(u, v) -> punkty: u biegnie wzdłuż linii opływu, v w poprzek.
Płyta leży na powierzchni (dowolnie wygiętej), ma fazę, boki i dno. Szwy są prawdziwymi szczelinami.
"""
import math

import numpy as np
from mathutils import Matrix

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

    def __call__(self, u):
        u = np.asarray(u, float)
        t, Y, M = self.t, self.Y, self.M
        c = np.clip(u, t[0], t[-1])
        i = np.clip(np.searchsorted(t, c, side='right') - 1, 0, len(t) - 2)
        h = (t[i + 1] - t[i])[..., None]
        a = (t[i + 1] - c)[..., None] / h
        b = 1 - a
        p = a * Y[i] + b * Y[i + 1] + ((a ** 3 - a) * M[i] + (b ** 3 - b) * M[i + 1]) * h * h / 6
        # poza końcami prosta styczna
        r = (u - c)[..., None]
        if np.any(r):
            d = (Y[i + 1] - Y[i]) / h + (-(3 * a * a - 1) * M[i] + (3 * b * b - 1) * M[i + 1]) * h / 6
            p = p + d * r
        return p

    def d(self, u, e=1e-3):
        return (self(np.asarray(u, float) + e) - self(np.asarray(u, float) - e)) / (2 * e)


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
def emituj_np(V, F, mat, gladko=True):
    W.dopisz(V, F, mat, gladko)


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


def podklad(S, mat='szew', h=-1.2, nu=60, nv=6, u=None, v=None, gr=0.0):
    """Ciągła powierzchnia pod płytami (widoczna w szwach). gr > 0 — zamknięta skorupa tej grubości."""
    u0, u1 = u or S.u
    v0, v1 = v or S.v
    U, V = np.meshgrid(np.linspace(u0, u1, nu + 1), np.linspace(v0, v1, nv + 1), indexing='ij')
    P, N, _, _ = S.ramka(U, V)
    F = _siatka(nu + 1, nv + 1, S.znak)
    if not gr:
        emituj_np(P + N * h, F, mat)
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
    s = np.r_[s0, np.linspace(s0 + fs, s1 - fs, nu + 1), s1]
    t = np.r_[t0, np.linspace(t0 + ft, t1 - ft, nv + 1), t1]
    hs = np.r_[h - f, np.full(nu + 1, h), h - f]
    ht = np.r_[h - f, np.full(nv + 1, h), h - f]
    Sg, Tg = np.meshgrid(s, t, indexing='ij')
    H = np.minimum.outer(hs, ht)
    P, N, _, _ = S.ramka(*uv(Sg, Tg))
    ni, nj = len(s), len(t)
    G = (P + N * H[..., None]).reshape(-1, 3)
    o = _obwod(ni, nj)
    dol = P.reshape(-1, 3)[o] - N.reshape(-1, 3)[o] * (d + dno)
    n = ni * nj
    F = _siatka(ni, nj, S.znak)
    m = len(o)
    for i in range(m):
        j = (i + 1) % m
        F.append((o[j], o[i], n + i, n + j) if S.znak > 0 else (o[i], o[j], n + j, n + i))
    F.append(tuple(n + i for i in (range(m - 1, -1, -1) if S.znak > 0 else range(m))))
    emituj_np(np.concatenate([G, dol]), F, mat)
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
        uc = np.interp(ciecia, ts, tu)
        # szerokość rzędu i przelicznik na u -> przesunięcie szwu na brzegach rzędu
        przes = []
        for i, q in enumerate(uc):
            a = S.p(q, vA(np.array(q)))
            b = S.p(q, vB(np.array(q)))
            szer = np.linalg.norm(b - a)
            e = (u1 - u0) * 1e-3
            tempo = np.linalg.norm(S.p(q + e, vs(np.array(q + e))) - S.p(q - e, vs(np.array(q - e)))) / (2 * e)
            k = skos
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
                ozdoba(S.macierz(m, mv, g), Lu * .36, Lv * .30, barwa)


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
def loft(przekroje, mat, gladko=True, konce=(True, True)):
    """Bryła z kolejnych przekrojów (tablica n x m x 3, przekrój przeciwnie do zegara patrząc w stronę +n)."""
    Q = np.asarray(przekroje, float)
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
    emituj_np(Q.reshape(-1, 3), F, mat, gladko)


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
    f = np.minimum(faza, np.minimum(w, h) * .3)
    kat = [(-w / 2, 0 * h), (w / 2, 0 * h), (w / 2, h - f), (w / 2 - f, h), (-w / 2 + f, h), (-w / 2, h - f)]
    Q = np.stack([P + S * a[:, None] + G * (b + dh)[:, None] for a, b in kat], axis=1)
    loft(Q, mat, gladko)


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

    def rdzen(self, t0, t1, cof, mat='grafit', n=48):
        t = np.linspace(t0, t1, n)
        h = self.ho(t)
        c = np.minimum(cof, self.w(t) * .22)
        Q = np.stack([self.wew(t, h - .5, c), self.wew(t, -h + .5, c), self.dol(t) + self.G(t) * 1.4, self.zew(t, -h + .5, c),
                      self.zew(t, h - .5, c), self.grz(t, -1.4)], axis=1)
        loft(Q, mat)

    def czub(self, t0, mat='zloto', pog=1.4, n=22):
        """Pełny czub (nakładka) od t0 do końca."""
        t = t0 + (1 - t0) * np.linspace(0, 1, n) ** .8
        h = self.ho(t)
        p = np.full(n, pog)
        Q = np.stack([self.pkt(t, -self.w(t) * self.ud(t) - p * .3, h), self.pkt(t, -self.w(t) * self.ud(t) - p * .3, -h),
                      self.pkt(t, 0 * t, -h - self.hd(t) - p), self.pkt(t, self.w(t) * (1 - self.ud(t)) + p * .3, -h),
                      self.pkt(t, self.w(t) * (1 - self.ud(t)) + p * .3, h), self.pkt(t, 0 * t, h + self.hg(t) + p)], axis=1)
        loft(Q, mat, True)
