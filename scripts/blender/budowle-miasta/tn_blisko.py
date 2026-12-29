# -*- coding: utf-8 -*-
"""Siatka poziomu „blisko”: te same wywołania co `tn_siatka.Siatka` i `tn_ksztalt.Ksztalt`, gęstsze i dokładniejsze wykonanie.

  ŁUK     liczba boków wynika z promienia: strzałka łuku ma najwyżej BLAD (6 mm, czyli mniej więcej piksel z 10 m)
  FAZA    ostra krawędź dostaje skos 1–4 cm z normalnymi sąsiednich ścian: łapie światło jak zaokrąglona, ściany zostają idealnie
          płaskie, a karta nie dostaje ani jednego dodatkowego wierzchołka (skos dzieli je ze ścianami)
  METRY   płyty biegną wzdłuż powierzchni, a na ścianie mieści się ich całkowita liczba połówek, więc fuga wypada w narożu

Rdzeń to ŚLAD (`Tor`: punkty w rzucie z normalnymi) i PROFIL [(odsunięcie, z)]. `zamiec` prowadzi profil po śladzie; bryła obrotowa,
listwa na ścianie, attyka i pudełko to ten sam ruch. Strona zewnętrzna: na prawo od śladu i na prawo od kierunku profilu (dla
profilu w górę — na zewnątrz). Ściana z normalnymi sama ustawia kolejność wierzchołków, więc nie da się jej odwrócić przez pomyłkę.
"""
import math
from mathutils import Matrix, Vector
from tn_ksztalt import RAD, Ksztalt

BLAD, KAT, FAZA = 0.006, 26.0, 0.04
COS = math.cos(math.radians(KAT))
PLYTA = 1.2                                                 # pół płyty okładziny w metrach (`materialTn`: 2,4 × 1,2 m na mijankę)


def segm(r, kat=360.0, blad=None, mn=8, mx=192):
    """Liczba boków łuku o promieniu r [m] i kącie `kat` [°]. Drobne części dostają większy błąd: ich obrys to kilka pikseli."""
    blad = blad or (BLAD if r > 2 else 0.008 if r > 0.8 else 0.010)
    n = math.pi / math.acos(1 - blad / r) if r > blad else 3
    return max(1, math.ceil(max(mn, min(mx, n)) * abs(kat) / 360 - 1e-6))


def faza(d):
    """Skos krawędzi bryły o najmniejszym wymiarze d [m]."""
    return min(FAZA, 0.12 * d) if d >= 0.16 else 0.0         # cieńsze niż dłoń: z 5 m skos miałby dwa piksele


class uklad:
    """`with uklad(S, p, …):` część w swoim układzie. `kat` — obrót wokół Z, `front` — normalna ściany, na którą patrzy −Y, `os` — kierunek osi Z."""

    def __init__(self, S, p, kat=0.0, front=None, os=None):
        if os is not None:
            R = Vector(os).normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
        else:
            R = Matrix.Rotation(math.atan2(front[0], -front[1]) if front is not None else kat * RAD, 4, 'Z')
        self.S, self.M = S, Matrix.Translation(Vector(p)) @ R

    def __enter__(self):
        self.stare = self.S.M
        self.S.M = self.stare @ self.M if self.stare is not None else self.M
        return self.S

    def __exit__(self, *_):
        self.S.M = self.stare


# ------------------------------------------------------------------------------------------------ ślad
class Wpis:
    __slots__ = ('p', 'm', 'n', 'u', 'dalej', 'kr')

    def __init__(self, p, m, n, u=0.0, dalej=True, kr=0):
        self.p, self.m, self.n, self.u, self.dalej, self.kr = p, m, n, u, dalej, kr


class Tor(list):
    """Ślad w rzucie. Punkt w odsunięciu d leży w `p + m · d`; `dlug` — metry całego obwodu."""
    zamk, dlug = True, 0.0

    def pary(self):
        k = len(self)
        for i in range(k if self.zamk else k - 1):
            a, b = self[i], self[(i + 1) % k]
            if a.dalej:
                yield a, b, a.u, b.u if i + 1 < k else self.dlug


def tor_kola(cx, cy, n, r, faza_=0.0, a0=0.0, a1=360.0):
    """Okrąg albo wycinek [°] dzielony na n; r — promień, na którym metry płyt są prawdziwe."""
    t = Tor()
    t.zamk = abs(a1 - a0 - 360) < 1e-6
    dl = math.radians(a1 - a0) * r
    t.dlug = max(1, round(dl / (2 * PLYTA))) * 2 * PLYTA if t.zamk and dl > 2 * PLYTA else dl
    for i in range(n if t.zamk else n + 1):
        a = faza_ + math.radians(a0 + (a1 - a0) * i / n)
        q = Vector((math.cos(a), math.sin(a)))
        t.append(Wpis(Vector((cx, cy)), q, q, t.dlug * i / n))
    return t


def tor_lamanej(pts, b=0.0, zamk=False, pomin=()):
    """Łamana albo obrys (CCW): łuki dostają wspólne normalne, naroże wypukłe skos b, wklęsłe zostaje ostre. `pomin` — krawędzie bez ściany."""
    P = []
    for p in pts:
        p = Vector((p[0], p[1]))
        if not P or (p - P[-1]).length > 1e-5:
            P.append(p)
    if zamk and (P[0] - P[-1]).length < 1e-5:
        P.pop()
    n = len(P)
    ile = n if zamk else n - 1
    T = [P[(i + 1) % n] - P[i] for i in range(ile)]
    L = [t.length for t in T]
    T = [t / d for t, d in zip(T, L)]
    N = [Vector((t.y, -t.x)) for t in T]
    w, nowy = Tor(), []                                      # nowy[i] — od tego wpisu zaczyna się osobna ściana (fuga w narożu)
    w.zamk = zamk
    for i in range(n):
        a = (i - 1) % n if zamk or i else None
        c = i if zamk or i < n - 1 else None
        a = None if a in pomin else a
        c_jest = c is not None and c not in pomin
        if a is None or not c_jest:
            q = N[a] if a is not None else (N[c] if c_jest else Vector((0.0, 0.0)))
            w.append(Wpis(P[i], q, q, dalej=c_jest, kr=i))
            nowy.append(True)
            continue
        na, nc = N[a], N[c]
        sr = (na + nc) / max(1 + na.dot(nc), 0.2)
        if na.dot(nc) > COS:
            w.append(Wpis(P[i], sr, (na * L[a] + nc * L[c]).normalized(), kr=i))
            nowy.append(False)
            continue
        q = min(b, 0.3 * L[a], 0.3 * L[c]) if na.cross(nc) > 0 else 0.0
        w.append(Wpis(P[i] - T[a] * q, sr, na, dalej=q > 1e-4, kr=a))
        w.append(Wpis(P[i] + T[c] * q, sr, nc, kr=i))
        nowy += [False, True]
    # metry: każda ściana między narożami mieści całkowitą liczbę połówek płyt
    k = len(w)
    poz = [w[i].p for i in range(k)]
    od = [i for i in range(k) if nowy[i]] or [0]
    if not zamk and od[0] != 0:
        od.insert(0, 0)
    kolej = [(od[0] + i) % k for i in range(k)] if zamk else list(range(k))
    u, x = 0.0, 0
    while x < k:
        y = x + 1
        while y < k and not nowy[kolej[y]]:
            y += 1
        ids = kolej[x:y] + ([kolej[y % k]] if zamk or y < k else [])
        od_ = [(poz[q] - poz[p]).length for p, q in zip(ids[:-1], ids[1:])]
        dl = sum(od_)
        pl = PLYTA * (2 if zamk and len(od) == 1 and not any(nowy) else 1)
        s = max(1, round(dl / pl)) * pl / dl if dl > 0.8 else 1.0
        for q, d in zip(ids[:-1] if len(ids) > 1 else ids, od_ or [0.0]):
            w[q].u = u
            u += d * s
        if not zamk and y >= k:
            w[ids[-1]].u = u
        x = y
    w.dlug = u
    if zamk and od[0]:                                       # ślad ma się zaczynać od zera, żeby para domykająca niosła pełny obwód
        w[:] = [w[i] for i in kolej]
    return w


# ------------------------------------------------------------------------------------------------ profil
def wygladz(prof, blad=0.008, mx=50.0):
    """Profil z kilku punktów → krzywa: tam, gdzie kolejne odcinki skręcają łagodnie w tę samą stronę, wstawia punkty łuku. Długie proste
    odcinki zostają proste, a naroża ostrzejsze niż `mx` zostają narożami. Zwraca (punkty, numer odcinka źródła dla każdego nowego)."""
    K, zr = [Vector(prof[0])], []
    for j in range(len(prof) - 1):
        if (Vector(prof[j + 1]) - K[-1]).length > 1e-6:
            K.append(Vector(prof[j + 1]))
            zr.append(j)
    m = len(zr)
    if m < 2:
        return [tuple(k) for k in K], zr
    D = [K[i + 1] - K[i] for i in range(m)]
    L = [d.length for d in D]
    D = [d / q for d, q in zip(D, L)]
    skret = [0.0] + [math.degrees(math.atan2(D[i - 1].cross(D[i]), max(-1, min(1, D[i - 1].dot(D[i]))))) for i in range(1, m)] + [0.0]
    lagodny = [0 < i < m and 2 < abs(skret[i]) < mx and any(0 < k < m and 2 < abs(skret[k]) < mx and skret[k] * skret[i] > 0 for k in (i - 1, i + 1)) for i in range(m + 1)]
    lagodny = [q or (0 < i < m and 2 < abs(skret[i]) < KAT) for i, q in enumerate(lagodny)]
    prosty = [max([L[k] for k in (i - 1, i + 1) if 0 <= k < m and lagodny[max(i, k)]] or [0]) < 0.4 * L[i] for i in range(m)]
    # krzywa odeszłaby od odcinka o ponad 10 cm: to prosta połać z trzech punktów, a leżące na niej świetliki i lampy schowałyby się pod nią
    prosty = [p or L[i] * sum(abs(skret[k]) for k in (i, i + 1) if lagodny[k]) / 2 * RAD / 8 > 0.10 for i, p in enumerate(prosty)]
    styczna = []
    for i in range(m + 1):
        if not lagodny[i]:
            styczna.append(None)
        elif prosty[i - 1] != prosty[min(i, m - 1)]:
            styczna.append(D[i - 1] if prosty[i - 1] else D[i])
        else:
            styczna.append((D[i - 1] * L[i] + D[i] * L[i - 1]).normalized())
    P, nr = [K[0]], []
    for i in range(m):
        t0, t1 = styczna[i] or D[i], styczna[i + 1] or D[i]
        kat = abs(math.degrees(t0.angle(t1, 0))) if not prosty[i] else 0.0
        ile = 1 if kat < 2 else max(1, min(8, math.ceil(math.sqrt(L[i] * kat * RAD / (8 * blad)))))
        for k in range(1, ile):                              # krzywa Hermite'a między stycznymi
            t = k / ile
            P.append(K[i] * (2 * t ** 3 - 3 * t ** 2 + 1) + t0 * L[i] * (t ** 3 - 2 * t ** 2 + t) + K[i + 1] * (-2 * t ** 3 + 3 * t ** 2) + t1 * L[i] * (t ** 3 - t ** 2))
            nr.append(zr[i])
        P.append(K[i + 1])
        nr.append(zr[i])
    return [tuple(p) for p in P], nr


def wygladz_sciezke(P, kat=7.0):
    """Łamana 3D o drobnych załamaniach (pętla, sznur, helisa) → ta sama krzywa o załamaniach najwyżej `kat` stopni; ostre kolana zostają."""
    P = [Vector(p) for p in P]
    if len(P) < 5:
        return P
    zamk = (P[0] - P[-1]).length < 1e-4
    Q = P[:-1] if zamk else P
    n = len(Q)
    w = lambda i: Q[i % n] if zamk else Q[max(0, min(n - 1, i))]
    sk = [math.degrees((w(i) - w(i - 1)).angle(w(i + 1) - w(i), 0)) if zamk or 0 < i < n - 1 else 0.0 for i in range(n)]
    if max(sk) > 45 or max(sk) < kat:
        return P
    out = []
    for i in range(n if zamk else n - 1):
        p0, p1, p2, p3 = w(i - 1), w(i), w(i + 1), w(i + 2)
        ile = max(1, math.ceil(max(sk[i], sk[(i + 1) % n]) / kat))
        L0, L, L2 = max((p1 - p0).length, 1e-9), max((p2 - p1).length, 1e-9), max((p3 - p2).length, 1e-9)
        t1 = ((p1 - p0) / L0 - (p2 - p0) / (L0 + L) + (p2 - p1) / L) * L       # styczne ważone długością: obok długiej prostej kolano nie przestrzela
        t2 = ((p2 - p1) / L - (p3 - p1) / (L + L2) + (p3 - p2) / L2) * L
        if p1 == p0:
            t1 = p2 - p1
        if p3 == p2:
            t2 = p2 - p1
        for k in range(ile):
            t = k / ile
            out.append(p1 * (2 * t ** 3 - 3 * t ** 2 + 1) + t1 * (t ** 3 - 2 * t ** 2 + t) + p2 * (-2 * t ** 3 + 3 * t ** 2) + t2 * (t ** 3 - t ** 2))
    return out + [P[-1]]


def profil(prof, b=None, kat=KAT, bez=()):
    """[(d, z)] → odcinki [(d0, z0, n0, s0, d1, z1, n1, s1, nr)]: naroża wypukłe ścięte o b, łagodne gładkie, wklęsłe ostre."""
    b, cos = FAZA if b is None else b, math.cos(math.radians(kat))
    K, nr = [Vector(prof[0])], []
    for j in range(len(prof) - 1):
        q = Vector(prof[j + 1])
        if (q - K[-1]).length > 1e-6:
            K.append(q)
            nr.append(j)
    m = len(nr)
    D = [K[i + 1] - K[i] for i in range(m)]
    L = [d.length for d in D]
    D = [d / q for d, q in zip(D, L)]
    N = [Vector((d.y, -d.x)) for d in D]
    zamk = m > 2 and (K[0] - K[-1]).length < 1e-6
    pocz, kon, skos = [None] * m, [None] * m, {}
    for k in range(m + (1 if zamk else 0)):
        a, c = k - 1, k % m
        if k == 0 and not zamk:
            continue
        if k == 0 or (k == m and not zamk):
            continue
        if D[a].dot(D[c]) > cos:
            q = (N[a] * L[a] + N[c] * L[c]).normalized()
            kon[a], pocz[c] = (K[k], q), (K[k], q)
        else:
            q = min(b, 0.3 * L[a], 0.3 * L[c]) if D[a].cross(D[c]) > 0 and nr[a] not in bez and nr[c] not in bez else 0.0
            kon[a], pocz[c] = (K[k] - D[a] * q, N[a]), (K[k] + D[c] * q, N[c])
            if q > 1e-4:
                skos[a] = True
    if pocz[0] is None:
        pocz[0] = (K[0], N[0])
    if kon[-1] is None:
        kon[-1] = (K[-1], N[-1])
    w, s = [], 0.0
    for i in range(m):
        (p, np_), (q, nq) = pocz[i], kon[i]
        d = (q - p).length
        w.append((p.x, p.y, tuple(np_), s, q.x, q.y, tuple(nq), s + d, nr[i]))
        s += d
        if skos.get(i):
            (r, nr_) = pocz[(i + 1) % m]
            d = (r - q).length
            w.append((q.x, q.y, tuple(nq), s, r.x, r.y, tuple(nr_), s + d, nr[i]))
            s += d
    return w


def profil_bryly(z0, z1, dol, gora):
    """Pionowa ściana ze skosem przy dnie i przy dachu (0 — bez skosu)."""
    w = []
    if dol:
        w.append((-dol, z0, (0.0, -1.0), 0.0, 0.0, z0 + dol, (1.0, 0.0), dol, 0))
    w.append((0.0, z0 + dol, (1.0, 0.0), dol, 0.0, z1 - gora, (1.0, 0.0), z1 - gora - z0, 0))
    if gora:
        w.append((0.0, z1 - gora, (1.0, 0.0), z1 - gora - z0, -gora, z1, (0.0, 1.0), z1 - z0, 0))
    return w


def zaokr(x0, x1, y0, y1, r, rogi=(1, 1, 1, 1), blad=None):
    """Prostokąt z zaokrąglonymi narożami, CCW od SE; rogi SE, NE, NW, SW: 0 — ostry."""
    P, n = [], segm(r, 90, blad)
    for k, (cx, cy, a0, px, py) in enumerate(((x1 - r, y0 + r, -90, x1, y0), (x1 - r, y1 - r, 0, x1, y1), (x0 + r, y1 - r, 90, x0, y1), (x0 + r, y0 + r, 180, x0, y0))):
        if rogi[k]:
            P += [(cx + r * math.cos(math.radians(a0 + 90 * i / n)), cy + r * math.sin(math.radians(a0 + 90 * i / n))) for i in range(n + 1)]
        else:
            P.append((px, py))
    return P


def _me(p, n):
    """Metry z położenia i normalnej wierzchołka, jak `uv_metry` w eksporterze."""
    x, y, z = abs(n[0]), abs(n[1]), abs(n[2])
    if z >= x and z >= y:
        return (p[0], p[1])
    return (p[1], p[2]) if x >= y else (p[0], p[2])


# ------------------------------------------------------------------------------------------------ siatka
class Blisko(Ksztalt):
    poziom = -1

    def __init__(self):
        super().__init__()
        self.nw = self.bm.loops.layers.float_vector.new('normalna')

    def f(self, pts, mat, gl=False, uv=False, metry=None, nor=None):
        """Ściana; `nor` — normalna wspólna albo po jednej na punkt (wtedy kolejność punktów poprawia się sama)."""
        n = len(pts)
        uv = ((0, 0), (1, 0), (1, 1), (0, 1)) if uv is True and n == 4 else (uv or None)
        if nor is not None and not hasattr(nor[0], '__len__'):
            nor = [nor] * n
        P, ktore = [], []
        for i, p in enumerate(pts):
            p = Vector(p)
            if not P or (p - P[-1]).length > 1e-5:
                P.append(p)
                ktore.append(i)
        if len(P) > 1 and (P[0] - P[-1]).length < 1e-5:
            P.pop()
            ktore.pop()
        if len(P) < 3:
            return None
        g = Vector((0, 0, 0))
        for a, b in zip(P, P[1:] + P[:1]):
            g += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
        if g.length < 1e-9:
            return None
        if nor is not None:
            N = [Vector(nor[i]).normalized() for i in ktore]
            if metry is None:
                me = [_me(p, q) for p, q in zip(P, N)]
            else:
                me = [metry[i] for i in ktore]
            if g.dot(sum(N, Vector((0, 0, 0)))) < 0:
                P.reverse(), N.reverse(), me.reverse(), ktore.reverse()
        else:
            N, me = None, [metry[i] for i in ktore] if metry is not None and len(metry) == n else None
        if self.M is not None:
            P = [self.M @ p for p in P]
            if N:
                R = self.M.to_3x3()
                N = [(R @ q).normalized() for q in N]
        fc = self.bm.faces.new([self.bm.verts.new(p) for p in P])
        fc.material_index, fc.smooth = self.mi(mat), gl or N is not None
        fc[self.gl] = self.g
        for i, lp in enumerate(fc.loops):
            if uv is not None:
                lp[self.uv].uv = uv[ktore[i]]
            if me is not None:
                lp[self.uvm].uv = me[i]
            if N is not None:
                lp[self.nw] = N[i]
        return fc

    # ---------------------------------------------------------------- profil po śladzie
    # tafla dostaje prawdziwą ramę i szprosy tam, gdzie rysuje je materiał: {materiał: (rama, krok szprosów [m])}
    RAMY = {'okno': ('rama', 1.1), 'szyba': ('rama', 1.6), 'szklo-hali': ('rama', 1.6), 'drzwi': ('rama', 1.2), 'solar': ('rama', None)}

    def tafla(self, pts, mat):
        self.grupa()
        P = [Vector(p) for p in pts]
        u = (P[1] - P[0]).normalized()
        n = (P[1] - P[0]).cross(P[3] - P[0])
        if n.length < 1e-9:
            return
        n.normalize()
        v = n.cross(u)
        self.f(P, mat, uv=True, nor=n)
        Q = [((p - P[0]).dot(u), (p - P[0]).dot(v)) for p in P]
        W, H = (max(q[k] for q in Q) - min(q[k] for q in Q) for k in (0, 1))
        if mat not in self.RAMY or min(W, H) < 0.35:
            return
        rama, krok = self.RAMY[mat]
        if mat == 'szyba' and abs(n.z) > 0.2:                # pochylone szkło kopuły niosą żebra budowli: szprosy zrobiłyby z niego pajęczynę
            krok = None
        w, g = (0.055, 0.04) if krok else (0.03, 0.03)
        A = Matrix((u, v, n)).transposed().to_4x4()
        A.translation = P[0]
        stare, self.M = self.M, self.M @ A if self.M is not None else A
        self.zamiec(tor_lamanej(Q, 0, True), [(0, -0.005), (0, g), (-w, g), (-w, -0.005)], rama, b=0)
        ile = max(1, round(W / krok)) if krok else 1
        for k in range(1, ile):                              # szprosy między dolną a górną krawędzią (także w trapezie)
            a, c = (Vector(Q[i]).lerp(Vector(Q[j]), k / ile) for i, j in ((0, 1), (3, 2)))
            for x0, x1, nn in ((-0.02, -0.02, (-1, 0, 0)), (0.02, 0.02, (1, 0, 0))):
                self.f([(a.x + x0, a.y + w, 0), (c.x + x1, c.y - w, 0), (c.x + x1, c.y - w, g), (a.x + x0, a.y + w, g)], rama, nor=nn)
            self.f([(a.x - 0.02, a.y + w, g), (a.x + 0.02, a.y + w, g), (c.x + 0.02, c.y - w, g), (c.x - 0.02, c.y - w, g)], rama, nor=(0, 0, 1))
        self.M = stare

    gladka = staticmethod(wygladz_sciezke)

    def toczony_brzeg(self, tor, prof, mat):
        """Profil z wygładzonymi przejściami (miękka krawędź dachu) poprowadzony po śladzie."""
        P, nr = wygladz(prof)
        self.zamiec(tor, P, mat, b=0, kat=50, metry='tor', v0=prof[0][1])

    def zamiec(self, tor, prof, mat, maty=None, b=None, kat=KAT, gotowy=False, metry='auto', v0=None, konce=None, dom=(), po_kr=None, bez=()):
        """Prowadzi profil po śladzie. `maty` — materiał odcinka profilu, `po_kr` — {krawędź śladu: materiał}, `metry` — 'auto' (poziome
        według rzutu z góry) albo 'tor' (wszędzie wzdłuż powierzchni, dla kopuł), `konce` — materiał czół otwartego śladu, `dom` — punkty domykające czoło."""
        self.grupa()
        od = prof if gotowy else profil(prof, b, kat, bez)
        v0 = od[0][1] if v0 is None else v0
        poz = lambda w, d, z: Vector((w.p.x + w.m.x * d, w.p.y + w.m.y * d, z))
        for d0, z0, n0, s0, d1, z1, n1, s1, nr in od:
            m = (maty.get(nr, mat) if isinstance(maty, dict) else maty[nr]) if maty else mat
            if m is None:
                continue
            for A, B, ua, ub in tor.pary():
                P = [poz(A, d0, z0), poz(B, d0, z0), poz(B, d1, z1), poz(A, d1, z1)]
                N = [(w.n.x * q[0], w.n.y * q[0], q[1]) for w, q in ((A, n0), (B, n0), (B, n1), (A, n1))]
                me = [(ua, v0 + s0), (ub, v0 + s0), (ub, v0 + s1), (ua, v0 + s1)]
                if metry == 'auto':
                    me = [(p.x, p.y) if abs(q[2]) > 0.9 else c for p, q, c in zip(P, N, me)]
                self.f(P, po_kr.get(A.kr, m) if po_kr else m, metry=me, nor=N)
        if konce and not tor.zamk:
            K = [(q[0], q[1]) for q in od] + [(od[-1][4], od[-1][5])] + list(dom)
            for w, zn in ((tor[0], -1), (tor[-1], 1)):
                self.f([poz(w, d, z) for d, z in K], konce, nor=(-w.n.y * zn, w.n.x * zn, 0.0))
        return od

    def pokrywa(self, tor, d, z, mat, gora=True):
        """Płaska pokrywa zamkniętego śladu."""
        self.f([(w.p.x + w.m.x * d, w.p.y + w.m.y * d, z) for w in tor], mat, nor=(0, 0, 1 if gora else -1))

    # ---------------------------------------------------------------- wywołania `Siatka`
    def sciana(self, A, B, z0, z1, mat, gl=False, uv=False):
        t = Vector((B[0] - A[0], B[1] - A[1])).normalized()
        n = (t.y, -t.x, 0.0)
        return self.f([(A[0], A[1], z0), (B[0], B[1], z0), (B[0], B[1], z1), (A[0], A[1], z1)], mat, uv=uv, nor=n)

    def pryzmat(self, poly, z0, z1, mat, gora=None, dol=None, gl=False, pomin=(), maty=None, b=None):
        xs, ys = [p[0] for p in poly], [p[1] for p in poly]
        b = faza(min(max(xs) - min(xs), max(ys) - min(ys), z1 - z0)) if b is None else b
        tor = tor_lamanej(poly, b, True, pomin)
        bg, bd = (b if gora else 0.0), (b if dol else 0.0)
        self.zamiec(tor, profil_bryly(z0, z1, bd, bg), mat, gotowy=True, po_kr=maty)
        if gora:
            self.pokrywa(tor, -bg, z1, gora)
        if dol:
            self.pokrywa(tor, -bd, z0, dol, False)
        return tor

    def box(self, x0, x1, y0, y1, z0, z1, mat, gora=None, dol=None, bez='', b=None):
        self.pryzmat([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, mat, gora=None if 'G' in bez else (gora or mat), dol=dol,
                     pomin=[i for i, k in enumerate('SENW') if k in bez], b=b)

    def obox(self, cx, cy, lx, ly, kat, z0, z1, mat, gora=None, dol=None, bez='', b=None):
        c, s = math.cos(math.radians(kat)), math.sin(math.radians(kat))
        poly = [(cx + c * x - s * y, cy + s * x + c * y) for x, y in ((-lx / 2, -ly / 2), (lx / 2, -ly / 2), (lx / 2, ly / 2), (-lx / 2, ly / 2))]
        self.pryzmat(poly, z0, z1, mat, gora=None if 'G' in bez else (gora or mat), dol=dol, pomin=[i for i, k in enumerate('SENW') if k in bez],
                     b=faza(min(lx, ly, z1 - z0)) if b is None else b)

    def obrot(self, cx, cy, prof, n, mat, gl=True, faza=0.0, maty=None, b=None, kat=KAT, metry='auto', a0=0.0, a1=360.0, konce=None, dom=(), dokladnie=False):
        """Bryła obrotowa. Liczba boków z promienia; `gl=False` przy n ≤ 8 zostaje graniastosłupem, `dokladnie` trzyma podane n."""
        R = max(p[0] for p in prof)
        if not gl and n <= 8:
            tor = tor_lamanej([(cx + R * math.cos(faza + 2 * math.pi * i / n), cy + R * math.sin(faza + 2 * math.pi * i / n)) for i in range(n)], 0.04, True)
            q = math.cos(math.pi / n)                        # odsunięcie liczy się od ściany, profil od naroża
            prof = [((r - R) * q, z) for r, z in prof]
            os_ = -R * q
        else:
            tor, os_ = tor_kola(cx, cy, n if dokladnie else max(segm(R, a1 - a0), min(n, 8)), R, faza, a0, a1), 0.0
        self._denka(tor, prof, mat, maty, b, kat, metry, os_, konce, dom)
        return tor

    def _denka(self, tor, prof, mat, maty, b, kat, metry, os_, konce, dom):
        """Profil dochodzący do osi: płaski koniec to jedna pokrywa zamiast wachlarza."""
        prof, m0 = list(prof), 0
        kat_ = lambda j: (maty.get(j, mat) if isinstance(maty, dict) else maty[j]) if maty else mat
        wci = lambda a, c: min(FAZA if b is None else b, 0.3 * (Vector(a) - Vector(c)).length)
        gora = dol = None
        if len(prof) > 1 and abs(prof[-1][0] - os_) < 1e-6 and abs(prof[-1][1] - prof[-2][1]) < 1e-6 and tor.zamk:
            gora = (prof[-2], kat_(len(prof) - 2))
        if len(prof) > 1 and abs(prof[0][0] - os_) < 1e-6 and abs(prof[0][1] - prof[1][1]) < 1e-6 and tor.zamk:
            dol = (prof[1], kat_(0))
        od = profil(prof, b, kat)
        zost = [q for q in od if not (gora and q[8] == len(prof) - 2) and not (dol and q[8] == 0 and q is od[0])]
        if gora and gora[1] is None:
            gora = None
        if dol and dol[1] is None:
            dol = None
        if zost:
            self.zamiec(tor, zost, mat, maty, gotowy=True, metry=metry, konce=konce, dom=dom)
        if gora:
            q = od[-1]
            self.pokrywa(tor, q[0], q[1], gora[1], prof[-1][0] <= prof[-2][0])
        if dol:
            q = od[0]
            self.pokrywa(tor, q[4], q[5], dol[1], False)

    blad_rury = 0.008                                       # strzałka boku rury; małe modele (sieć) ustawiają ciaśniejszą

    def rura(self, pts, r, n=0, mat='metal', kap0=False, kap1=False, gl=True, faza=0.0, blad=None, mn=8):
        """Rura po łamanej 3D; kolana mają mieć już swoje punkty (`tn_siatka.trasa` albo `rurociag`)."""
        self.grupa()
        n = segm(r, blad=blad or self.blad_rury, mn=mn)
        P, pts = [], wygladz_sciezke(pts)
        for p in pts:
            p = Vector(p)
            if not P or (p - P[-1]).length > 1e-4:
                P.append(p)
        if len(P) < 2:
            return
        zamk = len(P) > 3 and (P[0] - P[-1]).length < 1e-3
        if zamk:
            P.pop()
        k = len(P)
        kier = [(P[(i + 1) % k] - P[i]).normalized() for i in range(k if zamk else k - 1)]
        T = [(kier[i - 1] + kier[i]).normalized() if zamk or 0 < i < k - 1 else kier[0 if i == 0 else -1] for i in range(k)]
        u = Vector((0, 0, 1)).cross(T[0]) if abs(T[0].z) < 0.95 else Vector((1, 0, 0))
        R, s = [], 0.0
        for i, (p, t) in enumerate(zip(P, T)):
            u = (u - t * u.dot(t)).normalized()
            v = t.cross(u)
            sk = 1 / max(kier[i % len(kier)].dot(t), 0.6) if zamk or 0 < i < k - 1 else 1.0
            if i:
                s += (p - P[i - 1]).length
            K = [u * math.cos(faza + 2 * math.pi * j / n) + v * math.sin(faza + 2 * math.pi * j / n) for j in range(n)]
            R.append(([p + q * r * sk for q in K], K, s))
        ob = 2 * math.pi * r
        for i in range(k if zamk else k - 1):
            (A, NA, sa), (B, NB, sb) = R[i], R[(i + 1) % k]
            sb = sb if sb > sa else sa + (P[0] - P[-1]).length
            for j in range(n):
                j1 = (j + 1) % n
                self.f([A[j], A[j1], B[j1], B[j]], mat, nor=[NA[j], NA[j1], NB[j1], NB[j]], metry=[(ob * j / n, sa), (ob * (j + 1) / n, sa), (ob * (j + 1) / n, sb), (ob * j / n, sb)])
        if kap0 and not zamk:
            self.f(R[0][0], mat, nor=-T[0])
        if kap1 and not zamk:
            self.f(R[-1][0], mat, nor=T[-1])

    def pret(self, p0, p1, r, mat='zloto'):
        self.rura([p0, p1], r * 0.86, mat=mat, blad=0.012, mn=6)

    def wyciagnij(self, przekroj, p0, p1, u, v, mat, kap0=None, kap1=None, b=None, maty=None):
        """Przekrój [(a, b)] (CCW w osiach u, v) wyciągnięty od p0 do p1; `kap0` / `kap1` — materiał czół ze skosem."""
        self.grupa()
        p0, p1, u, v = Vector(p0), Vector(p1), Vector(u).normalized(), Vector(v).normalized()
        t = (p1 - p0).normalized()
        if sum(a[0] * c[1] - c[0] * a[1] for a, c in zip(przekroj, list(przekroj[1:]) + [przekroj[0]])) < 0:      # przekrój podany odwrotnie
            przekroj = list(reversed(przekroj))
        xs, ys = [q[0] for q in przekroj], [q[1] for q in przekroj]
        b = faza(min(max(xs) - min(xs), max(ys) - min(ys))) if b is None else b
        tor = tor_lamanej(przekroj, b, True)
        L = (p1 - p0).length
        q = lambda w, d, s: p0 + u * (w.p.x + w.m.x * d) + v * (w.p.y + w.m.y * d) + t * s
        s0, s1 = (min(b, 0.3 * L) if kap0 else 0.0), L - (min(b, 0.3 * L) if kap1 else 0.0)
        for A, B, ua, ub in tor.pary():
            na, nb = u * A.n.x + v * A.n.y, u * B.n.x + v * B.n.y
            m = maty.get(A.kr, mat) if maty else mat
            self.f([q(A, 0, s0), q(B, 0, s0), q(B, 0, s1), q(A, 0, s1)], m, nor=[na, nb, nb, na], metry=[(s0, ua), (s0, ub), (s1, ub), (s1, ua)])
            for jest, sa, sb, nn in ((kap0, s0, 0.0, -t), (kap1, s1, L, t)):
                if jest:
                    pa, pb = q(A, -b, sb), q(B, -b, sb)
                    self.f([q(A, 0, sa), q(B, 0, sa), pb, pa], m, nor=[na, nb, nn, nn], metry=[(sa, ua), (sa, ub), _me(pb, nn), _me(pa, nn)])
        for jest, s, nn in ((kap0, 0.0, -t), (kap1, L, t)):
            if jest:
                self.f([q(w, -b, s) for w in tor], jest, nor=nn)

    def belka(self, p0, p1, w, h=None, mat='rama', kap=False, b=None):
        p0, p1 = Vector(p0), Vector(p1)
        t, h = (p1 - p0).normalized(), h or w
        u = Vector((1, 0, 0)) if abs(t.z) > 0.95 else Vector((0, 0, 1)).cross(t).normalized()
        self.wyciagnij([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], p0, p1, u, t.cross(u), mat, kap and mat, kap and mat,
                       b=min(0.03, 0.14 * min(w, h)) if b is None else b)

    def pas(self, pts, z0, z1, d0, d1, mat, gora=True, dol=False, konce=True, uv=False, zamk=False, gl=False, front=True, b=None):
        if uv:                                               # tafla: płaskie czworokąty z UV 0…1
            return super().pas(pts, z0, z1, d0, d1, mat, gora=gora, dol=dol, konce=konce, uv=True, zamk=zamk, front=front)
        b = min(0.025, 0.35 * abs(d1 - d0), 0.25 * (z1 - z0)) if b is None else b
        tor = tor_lamanej(pts, b, zamk)
        prof = ([(d0, z0)] if dol else []) + [(d1, z0), (d1, z1)] + ([(d0, z1)] if gora else [])
        self.zamiec(tor, prof, mat, b=b, konce=mat if konce and abs(d1 - d0) > 1e-4 else None, dom=[] if gora and dol else ([(d0, z0)] if gora else [(d0, z1)] + ([] if dol else [(d0, z0)])))

    # ---------------------------------------------------------------- wywołania `Ksztalt`
    def toczona(self, prof, n, mat, maty=None, faza=0.0, a0=0.0, a1=360.0, metry=0, gl=True, mv=1.0):
        """Bryła obrotowa z profilu: boki i łuki profilu z promienia. Wielobok (n ≤ 8 bez wygładzania) zostaje wielobokiem."""
        pelna = abs(a1 - a0 - 360) < 1e-6
        if not gl and n <= 8 and pelna:
            return super().toczona(prof, n, mat, maty=maty, faza=faza, a0=a0, a1=a1, metry=metry, gl=False, mv=mv)
        self.grupa()
        P, nr = wygladz(prof) if gl else (list(prof), list(range(len(prof) - 1)))
        m = [maty[j] for j in nr] if maty else None
        R = max(p[0] for p in prof)
        tor = tor_kola(0, 0, max(segm(R, a1 - a0), 1 if not pelna else 8), R, faza * RAD, a0, a1)
        self._denka(tor, P, mat, m, None, 50.0 if gl else KAT, 'tor' if metry else 'auto', 0.0, None, ())

    def os(self, p0, p1, r0, r1, n, mat, kap0=None, kap1=None):
        """Stożek ścięty między dwoma punktami; czoła ze skosem."""
        p0, p1 = Vector(p0), Vector(p1)
        L = (p1 - p0).length
        prof, m = [(r0, 0.0), (r1, L)], [mat]
        if kap0 and r0 > 1e-4:
            prof, m = [(0.0, 0.0)] + prof, [kap0] + m
        if kap1 and r1 > 1e-4:
            prof, m = prof + [(0.0, L)], m + [kap1]
        with uklad(self, p0, os=p1 - p0):
            self.obrot(0, 0, prof, 0, mat, maty=m, b=0.02 if max(r0, r1) > 0.25 else 0)

    def skrzynka(self, x0, x1, y0, y1, z0, z1, mat, gora=None, f=0.0, boki=None, spod=None):
        """Prostopadłościan; `f` od 12 cm to prawdziwe zaokrąglenie, mniejsze i zerowe — skos z rozmiaru bryły."""
        B, gora = {**dict(S=mat, E=mat, N=mat, W=mat), **(boki or {})}, gora or mat
        gdzie = min(x1 - x0, y1 - y0, z1 - z0)
        r = min(f, 0.45 * gdzie) if f >= 0.12 else 0.0
        b = 0.0 if r else faza(gdzie)
        poly, lab = [], []
        for naroze, kat, przed, po in (((x1, y0), -90, 'S', 'E'), ((x1, y1), 0, 'E', 'N'), ((x0, y1), 90, 'N', 'W'), ((x0, y0), 180, 'W', 'S')):
            if r and B[przed] and B[po]:
                cx, cy = naroze[0] - r * (1 if naroze[0] == x1 else -1), naroze[1] - r * (1 if naroze[1] == y1 else -1)
                n = segm(r, 90)
                poly += [(cx + r * math.cos((kat + 90 * i / n) * RAD), cy + r * math.sin((kat + 90 * i / n) * RAD)) for i in range(n + 1)]
                lab += [mat] * n + [B[po]]
            else:
                poly.append(naroze)
                lab.append(B[po])
        otwarta = gora == 'brak'
        tor = tor_lamanej(poly, b, True, [i for i, m in enumerate(lab) if m is None])
        self.grupa()
        n, bg = max(2, segm(r, 90)) if r else 1, 0.0 if otwarta else (r or b)
        od = profil_bryly(z0, z1, b if spod else 0.0, 0.0 if r else bg)
        if r and not otwarta:
            od = profil([(0, z0), (0, z1 - r)] + [(-r + r * math.cos(90 * i / n * RAD), z1 - r + r * math.sin(90 * i / n * RAD)) for i in range(1, n + 1)], 0, 50)
        self.zamiec(tor, od, mat, gotowy=True, po_kr=dict(enumerate(lab)))
        if not otwarta:
            self.pokrywa(tor, -bg, z1, gora)
        if spod:
            self.pokrywa(tor, -b, z0, spod, False)

    def lukowa(self, prof, a0, a1, n, mat, maty=None, zaok=0.0, konce=None, zaok_n=3):
        super().lukowa(prof, a0, a1, max(n, segm(max(p[0] for p in prof), abs(a1 - a0))), mat, maty=maty, zaok=zaok, konce=konce, zaok_n=max(zaok_n, segm(zaok, 90)) if zaok else zaok_n)

    def loft(self, P, mat, zamk=True, kap0=None, kap1=None, maty=None, gl=True, metry=None):
        """Bryła z przekrojów; kanciasta (`gl=False`, zamknięty przekrój) dostaje skosy wzdłuż krawędzi z normalnymi swoich ścian."""
        n = len(P[0])
        if gl or not zamk or n > 12 or n < 3:
            return super().loft(P, mat, zamk=zamk, kap0=kap0, kap1=kap1, maty=maty, gl=gl, metry=metry)
        self.grupa()
        P = [[Vector(p) for p in r] for r in P]
        bok = min((r[j] - r[(j + 1) % n]).length for r in P for j in range(n))
        dl = min(max((a[j] - b[j]).length for j in range(n)) for a, b in zip(P, P[1:]))
        b = min(FAZA, 0.12 * bok, 0.2 * dl) if bok > 0.12 else 0.0
        # dwa punkty na każde naroże przekroju: koniec poprzedniej i początek następnej ściany
        R = [[(r[j] + (r[j - 1] - r[j]).normalized() * b, r[j] + (r[(j + 1) % n] - r[j]).normalized() * b) if b else (r[j], r[j]) for j in range(n)] for r in P]
        for i in range(len(P) - 1):
            N = [(P[i][(j + 1) % n] - P[i][j]).cross(P[i + 1][j] - P[i][j]) for j in range(n)]
            N = [q.normalized() if q.length > 1e-9 else None for q in N]
            for j in range(n):
                k, m = (j + 1) % n, maty(i, j) if maty else mat
                if m is not None and N[j]:
                    self.f([R[i][j][1], R[i][k][0], R[i + 1][k][0], R[i + 1][j][1]], m, nor=N[j], metry=metry(i, j) if metry else None)
                p = maty(i, j - 1 if j else n - 1) if maty else mat
                if b and N[j] and N[j - 1] and m is not None and p is not None and N[j].angle(N[j - 1], 0) > 0.2:
                    self.f([R[i][j][0], R[i][j][1], R[i + 1][j][1], R[i + 1][j][0]], p, nor=[N[j - 1], N[j], N[j], N[j - 1]])
        for kap, r, q in ((kap0, R[0], P[1][0] - P[0][0]), (kap1, R[-1], P[-2][0] - P[-1][0])):
            if kap:
                K = [p for para in r for p in para]
                g = (K[2] - K[0]).cross(K[-1] - K[0])
                self.f(K, kap, nor=(g if g.dot(q) < 0 else -g).normalized())

    # ---------------------------------------------------------------- zakończenie
    # gładka bryła zieleni → (ciemny rdzeń, liście); razem dają w średniej tę samą barwę, więc przy zmianie poziomu nic nie miga
    LISCIE = {'zywoplot': ('lisc-2', ('lisc-3', 'lisc-4', 'lisc-4', 'lisc-5')), 'zywoplot-2': ('lisc-3', ('lisc-4', 'lisc-4', 'lisc-5', 'lisc-5'))}

    ulistnia = True                                         # meble ulicy mają własne rośliny i wyłączają to dla siebie

    def ulistnij(self, gesto=115.0, najwiecej=15000):
        """Żywopłoty i klomby z gładkich brył dostają z bliska liście i płatki: romby ok. 17 cm, jak żywopłot w parkach."""
        import random
        los, L = random.Random(7), []
        for fc in list(self.bm.faces):
            nm = self.mats[fc.material_index]
            if nm in self.LISCIE or nm.startswith('kwiat-'):
                P = [v.co.copy() for v in fc.verts]
                T = [(P[0], a, b, (a - P[0]).cross(b - P[0])) for a, b in zip(P[1:], P[2:])]
                n = sum((t[3] for t in T), Vector((0, 0, 0)))
                if n.length > 0.06 and n.normalized().z > -0.5:             # źdźbła i pojedyncze kwiaty z ulicy zostają, jak są
                    L.append((nm, T, n.normalized(), sum(t[3].length for t in T) / 2))
                    if nm in self.LISCIE:
                        fc.material_index = self.mi(self.LISCIE[nm][0])
        razem = sum(q[3] for q in L)
        if not razem:
            return 0
        g, dlug, ile = min(gesto, najwiecej / razem), 0.0, 0
        self.grupa()
        for nm, T, n, pole in L:
            dlug += pole * g
            while dlug >= 1.0:
                dlug -= 1.0
                k = los.random() * sum(t[3].length for t in T)
                for t in T:
                    k -= t[3].length
                    if k <= 0:
                        break
                u, v = los.random(), los.random()
                if u + v > 1:
                    u, v = 1 - u, 1 - v
                p = t[0] + (t[1] - t[0]) * u + (t[2] - t[0]) * v
                q = Vector((los.gauss(0, 1), los.gauss(0, 1), los.gauss(0, 1))).normalized()
                w = (n + q * 0.55).normalized()                              # liść odchylony od ściany
                a = w.cross(q if abs(w.dot(q)) < 0.95 else Vector((0.3, 0.5, 0.8))).normalized()
                b = w.cross(a)
                kwiat = nm.startswith('kwiat-') and los.random() < 0.78
                dl = 0.15 * los.uniform(0.7, 1.3) * (0.8 if kwiat else 1.0)
                sz = dl * (0.85 if kwiat else 0.6)
                p = p + n * los.uniform(0.0, 0.055)
                mat = nm if kwiat else los.choice(self.LISCIE[nm][1] if nm in self.LISCIE else ('lisc-3', 'lisc-4', 'lisc-5'))
                self.f([p + a * dl / 2, p + b * sz / 2, p - a * dl / 2, p - b * sz / 2], mat, nor=(n * 0.65 + w * 0.35).normalized())
                ile += 1
        return ile

    def gotowa(self, nazwa, materialy):
        """Jak w `Siatka`, z normalnymi podanymi przy budowie."""
        import numpy as np
        if self.ulistnia:
            M, self.M = self.M, None
            self.ulistnij()
            self.M = M
        ob = super().gotowa(nazwa, materialy)
        me = ob.data
        n = len(me.loops)
        a = np.empty(n * 3, np.float32)
        me.attributes['normalna'].data.foreach_get('vector', a)
        c = np.empty(n * 3, np.float32)
        me.corner_normals.foreach_get('vector', c)
        a, c = a.reshape(-1, 3), c.reshape(-1, 3)
        jest = np.linalg.norm(a, axis=1) > 0.5
        c[jest] = a[jest]
        me.attributes.remove(me.attributes['normalna'])
        me.attributes.remove(me.attributes['grupa'])
        me.attributes.new('custom_normal', 'FLOAT_VECTOR', 'CORNER').data.foreach_set('vector', c.ravel())
        me.update()
        return ob
