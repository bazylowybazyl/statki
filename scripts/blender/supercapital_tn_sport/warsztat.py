"""Warsztat supercapitala Terra Novy: siatki, połacie z blach, galerie burtowe, drobny osprzęt.

Układ: +X dziób, +Y lewa burta, +Z góra, 1 jednostka = 1 j. gry, z = 0 to oś dysz głównych.
Każda blacha jest zamkniętą bryłą z fazą i leży na swojej ścianie kadłuba (dowolny skos).
Części parzyste buduje się raz, w układzie lewej burty; `strona(-1)` odbija je na prawą.
"""
import math
import random
import zlib
from contextlib import contextmanager

import bpy
import numpy as np
from mathutils import Matrix, Vector

CZESCI = []
PALETA = {}
los = random.Random(1)
_strona = [1]
_uklad = [Matrix.Identity(4)]


class Czesc:
    __slots__ = ('dzial', 'nazwa', 'pivot', 'v', 'f', 'm', 'g')

    def __init__(self, dzial, nazwa, pivot):
        self.dzial, self.nazwa, self.pivot = dzial, nazwa, pivot
        self.v, self.f, self.m, self.g = [], [], [], []


def nowa(dzial, nazwa, pivot=None):
    """Nowy obiekt. Losowanie zależy od nazwy bez burty, więc obie burty są lustrzane."""
    los.seed(zlib.crc32(nazwa.encode()))
    s = _strona[-1]
    if s:
        nazwa += ' L' if s > 0 else ' P'
        if pivot:
            pivot = (pivot[0], pivot[1] * s, pivot[2])
    CZESCI.append(Czesc(dzial, nazwa, pivot))


@contextmanager
def strona(s):
    _strona.append(s)
    yield
    _strona.pop()


def obie(funkcja, *a, **k):
    for s in (1, -1):
        with strona(s):
            funkcja(*a, **k)


@contextmanager
def srodek():
    """Część na osi okrętu: bez dopisku burty i bez odbicia."""
    _strona.append(0)
    yield
    _strona.pop()


@contextmanager
def uklad(m):
    _uklad.append(_uklad[-1] @ m)
    yield
    _uklad.pop()


def przesun(x, y, z, kat=0.0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(kat, 4, 'Z')


def zszyj(V, F):
    """Scala pokrywające się wierzchołki jednej bryły i usuwa ściany bez pola (płytki bez fazy, końce zbiegające się w klin)."""
    q = np.round(V * 1000).astype(np.int64) + (1 << 20)
    _, pierw, odw = np.unique((q[:, 0] << 42) | (q[:, 1] << 21) | q[:, 2], return_index=True, return_inverse=True)
    if len(pierw) == len(V):
        return V, F
    kol = np.sort(pierw)
    mapa = np.searchsorted(kol, pierw)[odw].tolist()
    S = []
    for s in F:
        t = [mapa[i] for i in s]
        t = [a for a, b in zip(t, t[1:] + t[:1]) if a != b]
        if len(set(t)) > 2:
            S.append(t)
    return V[kol], S


def dopisz(V, F, mat, gladko):
    """Dokłada jedną zamkniętą bryłę do bieżącego obiektu (układ, odbicie na prawą burtę)."""
    c = CZESCI[-1]
    M = np.array(_uklad[-1])
    V, F = zszyj(np.asarray(V, float).reshape(-1, 3) @ M[:3, :3].T + M[:3, 3], F)
    lustro = _strona[-1] < 0
    if lustro:
        V = V * (1, -1, 1)
    n = len(c.v)
    c.v.extend(map(tuple, V.tolist()))
    c.f.extend(tuple(n + i for i in (reversed(s) if lustro else s)) for s in F)
    c.m.extend([mat] * len(F))
    c.g.extend([gladko] * len(F))


def emituj(v, f, mat, gladko=False):
    dopisz([tuple(p) for p in v], f, mat, gladko)


# ---------------------------------------------------------------- wielokąty 2D (wypukłe, przeciwnie do zegara)
def pole(p):
    return .5 * sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))


def odsun(p, d):
    """Odsunięcie krawędzi do środka o d (liczba albo lista na krawędź)."""
    n = len(p)
    ds = d if isinstance(d, (list, tuple)) else [d] * n
    L = []
    for i in range(n):
        a, b = p[i], p[(i + 1) % n]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1e-9
        L.append((a[0] - dy / l * ds[i], a[1] + dx / l * ds[i], dx / l, dy / l))
    q = []
    for i in range(n):
        ax, ay, au, av = L[i - 1]
        bx, by, bu, bv = L[i]
        w = au * bv - av * bu
        if abs(w) < 1e-4:
            q.append((bx, by))
        else:
            t = ((bx - ax) * bv - (by - ay) * bu) / w
            q.append((ax + au * t, ay + av * t))
    return q


def odsun_ostroznie(p, d):
    """Jak `odsun`, ale zmniejsza odsunięcie, gdy wielokąt by się wywrócił."""
    A = pole(p)
    k = 1.0
    for _ in range(6):
        q = odsun(p, [x * k for x in d] if isinstance(d, (list, tuple)) else d * k)
        if pole(q) > A * .02 and all((q[(i + 1) % len(q)][0] - q[i][0]) * (p[(i + 1) % len(p)][0] - p[i][0])
                                     + (q[(i + 1) % len(q)][1] - q[i][1]) * (p[(i + 1) % len(p)][1] - p[i][1]) > -1e-6
                                     for i in range(len(p))):
            return q
        k *= .5
    return p


def tnij(p, o, n):
    """Cięcie prostą przez o z normalną n. Zwraca (strona dodatnia, strona ujemna)."""
    A, B = [], []
    d = [(x - o[0]) * n[0] + (y - o[1]) * n[1] for x, y in p]
    for i in range(len(p)):
        j = (i + 1) % len(p)
        if d[i] >= -1e-6:
            A.append(p[i])
        if d[i] <= 1e-6:
            B.append(p[i])
        if (d[i] > 1e-6 and d[j] < -1e-6) or (d[i] < -1e-6 and d[j] > 1e-6):
            t = d[i] / (d[i] - d[j])
            x = (p[i][0] + (p[j][0] - p[i][0]) * t, p[i][1] + (p[j][1] - p[i][1]) * t)
            A.append(x)
            B.append(x)
    return (A if len(A) > 2 else []), (B if len(B) > 2 else [])


def rozmiar(p):
    x = [q[0] for q in p]
    y = [q[1] for q in p]
    return min(x), max(x), min(y), max(y)


def wewnatrz(p, x, y, zapas=0.0):
    for a, b in zip(p, p[1:] + p[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1e-9
        if (dx * (y - a[1]) - dy * (x - a[0])) / l < zapas:
            return False
    return True


def podziel(p, cel, najm):
    """Losowy podział na blachy: duże obok małych, szwy mijają się jak w poszyciu."""
    x0, x1, y0, y1 = rozmiar(p)
    a, b = x1 - x0, y1 - y0
    if max(a, b * 1.25) < cel * los.uniform(.8, 1.75):
        return [p]
    wzdluz = a > b * los.uniform(1.0, 1.5)
    for proba in (los.uniform(.33, .67), .5):
        if wzdluz:
            A, B = tnij(p, (x0 + a * proba, 0), (1, 0))
        else:
            A, B = tnij(p, (0, y0 + b * proba), (0, 1))
        if A and B:
            dobre = True
            for q in (A, B):
                r = rozmiar(q)
                if min(r[1] - r[0], r[3] - r[2]) < najm or pole(q) < najm * najm * .8:
                    dobre = False
            if dobre:
                return podziel(A, cel, najm) + podziel(B, cel, najm)
    return [p]


# ---------------------------------------------------------------- bryły w bieżącym układzie
def gran(p, z0, z1, mat, f=.4, gora=None, fd=0.0):
    """Graniastosłup z fazą górnych krawędzi. `gora` — inny obrys wierzchu (skosy ścian)."""
    if z1 - z0 < 1e-3:                      # tło modułu głębsze niż wnęka: nic nie widać
        return
    if pole(p) < 0:
        p = p[::-1]
        gora = gora[::-1] if gora else None
    g = gora or p
    n = len(p)
    f = min(f, (z1 - z0) * .45)
    v = [(x, y, z0) for x, y in (odsun_ostroznie(p, fd) if fd else p)]
    pas = [list(range(n))]
    if fd:
        v += [(x, y, z0 + fd) for x, y in p]
        pas.append([n + i for i in range(n)])
    if f > 0:
        k = (z1 - f - z0) / (z1 - z0)
        v += [(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, z1 - f) for a, b in zip(p, g)]
        pas.append([len(v) - n + i for i in range(n)])
        g = odsun_ostroznie(g, f)
    v += [(x, y, z1) for x, y in g]
    pas.append([len(v) - n + i for i in range(n)])
    s = [tuple(reversed(pas[0])), tuple(pas[-1])]
    for a, b in zip(pas, pas[1:]):
        s += [(a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]) for i in range(n)]
    emituj(v, s, mat)


def prostokat(x, y, dx, dy, c=0.0, kat=0.0):
    u, w = dx / 2, dy / 2
    c = min(c, u * .9, w * .9)
    if c > .02:
        p = [(-u + c, -w), (u - c, -w), (u, -w + c), (u, w - c), (u - c, w), (-u + c, w), (-u, w - c), (-u, -w + c)]
    else:
        p = [(-u, -w), (u, -w), (u, w), (-u, w)]
    k, s = math.cos(kat), math.sin(kat)
    return [(x + k * i - s * j, y + s * i + k * j) for i, j in p]


def pud(x, y, z0, z1, dx, dy, mat, f=.4, c=0.0, kat=0.0, zw=0.0):
    p = prostokat(x, y, dx, dy, c, kat)
    gran(p, z0, z1, mat, f, odsun_ostroznie(p, zw) if zw else None)


def _baza(d):
    d = Vector(d).normalized()
    u = d.cross(Vector((0, 0, 1)))
    if u.length < 1e-3:
        u = d.cross(Vector((0, 1, 0)))
    u.normalize()
    return d, u, d.cross(u)


def obrot(o, os, prof, mat, n=24, gladko=True, faza=0.0):
    """Bryła obrotowa: prof = [(t wzdłuż osi, promień)…]. Jedna zamknięta siatka, zwrot ścian z objętości.

    Promień 0 to wierzchołek, inne końce dostają denka. Profil wracający do pierwszego punktu daje pierścień.
    Ostre załamania zaznacza na końcu `set_sharp_from_angle`."""
    o = Vector(o)
    d, u, w = _baza(os)
    P = []
    for t, r in prof:
        if not P or abs(t - P[-1][0]) + abs(r - P[-1][1]) > 1e-6:
            P.append((t, r))
    pierscien = len(P) > 3 and abs(P[0][0] - P[-1][0]) + abs(P[0][1] - P[-1][1]) < 1e-6
    if pierscien:
        P.pop()
    pary = list(zip(P, P[1:] + (P[:1] if pierscien else [])))
    if sum((b[0] - a[0]) * (a[1] ** 2 + a[1] * b[1] + b[1] ** 2) for a, b in pary) < 0:
        P.reverse()
    kat = [(math.cos(math.tau * k / n + faza), math.sin(math.tau * k / n + faza)) for k in range(n)]
    v, pas, f = [], [], []
    for t, r in P:
        if r < 1e-6:
            pas.append([len(v)] * n)
            v.append(tuple(o + d * t))
        else:
            pas.append(list(range(len(v), len(v) + n)))
            v += [tuple(o + d * t + (u * c + w * s) * r) for c, s in kat]
    for a, b in zip(pas, pas[1:] + (pas[:1] if pierscien else [])):
        for k in range(n):
            m = (k + 1) % n
            s = tuple(dict.fromkeys((a[k], a[m], b[m], b[k])))
            if len(s) > 2:
                f.append(s)
    if not pierscien:
        if P[0][1] > 1e-6:
            f.append(tuple(reversed(pas[0])))
        if P[-1][1] > 1e-6:
            f.append(tuple(pas[-1]))
    emituj(v, f, mat, gladko)


def walec(a, b, r, mat, n=12, r2=None):
    a, b = Vector(a), Vector(b)
    obrot(a, b - a, [(0, r), ((b - a).length, r if r2 is None else r2)], mat, n)


def belka(a, b, w, h, mat, gora=(0, 0, 1)):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    s = d.cross(Vector(gora))
    if s.length < 1e-3:
        s = d.cross(Vector((1, 0, 0)))
    s.normalize()
    g = s.cross(d)
    s, g = s * (w / 2), g * (h / 2)
    v = [tuple(p + x) for p in (a, b) for x in (-s - g, s - g, s + g, -s + g)]
    emituj(v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], mat)


def rura(p, r, mat, n=8, obejmy=0.0, luk=2.6, mat_o='tytan'):
    """Rura po łamanej z zaokrąglonymi kolanami i obejmami co `obejmy` j."""
    P = [Vector(q) for q in p]
    S = [P[0]]
    for A, B, C in zip(P, P[1:], P[2:]):
        d1, d2 = B - A, C - B
        l1, l2 = d1.length, d2.length
        d1 /= l1
        d2 /= l2
        k = d1.angle(d2)
        if k < .03:
            S.append(B)
            continue
        t = min(r * luk * math.tan(k / 2), l1 * .45, l2 * .45)
        A1, C1 = B - d1 * t, B + d2 * t
        S += [A1 * (1 - q) ** 2 + B * (2 * q * (1 - q)) + C1 * q * q for q in (0, .25, .5, .75, 1)]
    S.append(P[-1])
    nr = None
    v = []
    for i, q in enumerate(S):
        t = (S[min(i + 1, len(S) - 1)] - S[max(i - 1, 0)]).normalized()
        if nr is None:
            nr = _baza(t)[1]
        nr = (nr - t * nr.dot(t)).normalized()
        b = t.cross(nr)
        v += [tuple(q + (nr * math.cos(math.tau * k / n) + b * math.sin(math.tau * k / n)) * r) for k in range(n)]
    f = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(S) - 1) for k in range(n)]
    f += [tuple(reversed(range(n))), tuple(range(len(v) - n, len(v)))]
    emituj(v, f, mat, True)
    if obejmy:
        for A, B in zip(P, P[1:]):
            L = (B - A).length
            m = int(L / obejmy)
            for i in range(m):
                c = A + (B - A) * ((i + .5) / m)
                d = (B - A).normalized()
                obrot(c - d * r * .45, d, [(0, r * 1.32), (r * .9, r * 1.32)], mat_o, n)


def czasza(o, r, h, mat, n=28, m=7, os=(0, 0, 1)):
    R = (r * r + h * h) / (2 * h)
    a = math.asin(min(1, r / R))
    prof = [(R * math.cos(a * (1 - k / m)) - (R - h), R * math.sin(a * (1 - k / m))) for k in range(m + 1)]
    obrot(o, os, prof, mat, n)


# ---------------------------------------------------------------- ściany kadłuba
def normalna(p):
    n = Vector((0, 0, 0))
    for a, b in zip(p, p[1:] + p[:1]):
        n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    return n.normalized()


def rama(p, os=(1, 0, 0)):
    """Układ ściany: macierz (u wzdłuż okrętu, v w poprzek, n na zewnątrz) i obrys 2D."""
    P = [Vector(q) for q in p]
    n = normalna(P)
    c = sum(P, Vector()) / len(P)
    u = Vector(os) - n * n.dot(Vector(os))
    if u.length < .05:
        u = Vector((0, 1, 0)) - n * n.y
    u.normalize()
    v = n.cross(u)
    M = Matrix(((u.x, v.x, n.x, c.x), (u.y, v.y, n.y, c.y), (u.z, v.z, n.z, c.z), (0, 0, 0, 1)))
    return M, [((q - c).dot(u), (q - c).dot(v)) for q in P]


ODCIENIE = {'kosc': ('kosc', 'kosc', 'kosc', 'kosc_j', 'kosc_c'), 'popiel': ('popiel', 'popiel', 'popiel_c'),
            'grafit': ('grafit', 'grafit', 'grafit_j')}


def odcien(mat):
    return los.choice(ODCIENIE.get(mat, (mat,)))


def polac(p, cel=52, mat='kosc', h=(.8, 1.7), szew=1.0, brzeg=-.35, gr=5, detal=.4, pasy=(), os=(1, 0, 0),
          podklad='szew', najm=None, faza=.42):
    """Ściana kadłuba z blach. `p` — wielokąt 3D przeciwnie do zegara patrząc z zewnątrz.
    `pasy` — malowanie: (x0, x1, materiał) w układzie okrętu; krawędź pasa wypada na szwie."""
    M, q = rama(p, os)
    najm = najm or cel * .3
    with uklad(M):
        gran(odsun_ostroznie(q, .3), -gr, 0, podklad, 0)
        kawalki = [(q, None)]
        o, ux, vx = M.translation, M.col[0].x, M.col[1].x
        for x0, x1, m in pasy:
            nast = []
            for k, stary in kawalki:
                if stary:
                    nast.append((k, stary))
                    continue
                lin = lambda x: ((ux * (x - o.x) / (ux * ux + vx * vx), vx * (x - o.x) / (ux * ux + vx * vx)), (ux, vx))
                A, B = tnij(k, *lin(x0))
                if B:
                    nast.append((B, None))
                if A:
                    C, D = tnij(A, *lin(x1))
                    if C:
                        nast.append((C, None))
                    if D:
                        nast.append((D, m))
            kawalki = nast
        for k, barwa in kawalki:
            if pole(k) < 6:
                continue
            for b in podziel(k, cel, najm):
                ds = []
                for a, c in zip(b, b[1:] + b[:1]):
                    s = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
                    ds.append(brzeg if _na_brzegu(q, s) else szew / 2)
                b2 = odsun_ostroznie(b, ds)
                g = los.uniform(*h)
                gran(b2, -.6, g, odcien(barwa or mat), faza)
                if detal and los.random() < detal:
                    ozdob(b2, g, barwa or mat)
    return M


def _na_brzegu(q, s):
    for a, b in zip(q, q[1:] + q[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1e-9
        if abs((dx * (s[1] - a[1]) - dy * (s[0] - a[0])) / l) < .02:
            return True
    return False


def ozdob(b, z, mat):
    """Jeden element na blachę: właz, żaluzja, nakładka, skrzynki albo rowek. Reszta zostaje spokojna."""
    x0, x1, y0, y1 = rozmiar(b)
    cx, cy = sum(p[0] for p in b) / len(b), sum(p[1] for p in b) / len(b)
    a, c = (x1 - x0) / 2, (y1 - y0) / 2
    for _ in range(12):
        if all(wewnatrz(b, cx + i * a, cy + j * c, 2.4) for i in (-1, 1) for j in (-1, 1)):
            break
        a *= .84
        c *= .84
    else:
        return
    if min(a, c) < 4:
        return
    with uklad(przesun(cx, cy, z)):
        r = los.random()
        if r < .30:
            wlaz(min(a * 1.5, 34), min(c * 1.5, 26), mat)
        elif r < .48 and a > 7:
            kratka(min(a * 1.3, 30), min(c * 1.3, 18))
        elif r < .72:
            f = min(a, c) * .35
            pud(0, 0, -.2, 1.5, a * 1.62, c * 1.62, odcien(mat), .5, f)
            if los.random() < .5:
                pud(a * .35, -c * .45, 1.4, 2.0, a * .45, 1.4, 'tytan', .1)
        elif r < .86:
            for i in range(los.randint(2, 4)):
                dx, dy = los.uniform(3, 9), los.uniform(2.5, 6)
                pud(los.uniform(-a + 5, a - 5) if a > 6 else 0, los.uniform(-c + 4, c - 4) if c > 5 else 0, -.2,
                    los.uniform(1.2, 3.2), dx, dy, los.choice((mat, 'tytan', 'popiel')), .35, 1)
        else:
            pud(0, c * .5, -.1, .16, a * 1.7, .8, 'szew', 0)
            pud(-a * .4, -c * .4, -.1, .16, .8, c * .9, 'szew', 0)


def wlaz(dx, dy, mat='kosc'):
    c = min(dx, dy) * .16
    pud(0, 0, -.2, .9, dx, dy, 'tytan', .25, c)
    pud(0, 0, .8, 2.0, dx - 2.6, dy - 2.6, odcien(mat), .45, c * .8)
    for s in (-1, 1):
        pud(s * dx * .27, dy * .5 - .8, .6, 2.5, dx * .14, 2.2, 'stal', .2)
    pud(0, -dy * .28, 1.9, 2.5, dx * .3, 1.1, 'grafit', .1)


def kratka(dx, dy, mat='tytan'):
    pud(0, 0, -.2, 1.5, dx, dy, mat, .3, 1.5)
    pud(0, 0, 1.4, 1.62, dx - 2.4, dy - 2.4, 'szew', 0, 1)
    n = max(3, int(dx / 3.4))
    d = (dx - 3) / n
    for i in range(n):
        pud(d * (i - (n - 1) / 2), 0, 1.5, 2.5, d * .45, dy - 3, 'stal', .2)


def lampy(x, y, z, n, odstep=4.4, mat='swiatlo', dx=2.4, dy=1.5, kat=0.0):
    with uklad(przesun(x, y, z, kat)):
        pud(0, 0, -.2, .5, n * odstep + 1.6, dy + 1.8, 'grafit', .15, .6)
        for i in range(n):
            pud((i - (n - 1) / 2) * odstep, 0, .4, .95, dx, dy, mat, 0)


# ---------------------------------------------------------------- galeria burtowa: ciemna wnęka z maszynownią
def galeria(a, b, z0, z1, gl=13, modul=36, okna=.3, swiatla=True, konce=(0, 0), barwa_l=None):
    """Wnęka między górnym a dolnym pancerzem wzdłuż odcinka a → b (x, y); na zewnątrz jest prawa strona odcinka."""
    A, B = Vector((*a, 0)), Vector((*b, 0))
    L = (B - A).length
    u = (B - A).normalized()
    n = Vector((u.y, -u.x, 0))
    c = (A + B) / 2 + Vector((0, 0, (z0 + z1) / 2))
    # układ ściany: x wzdłuż, y w górę, z na zewnątrz
    M = Matrix(((u.x, 0, n.x, c.x), (u.y, 0, n.y, c.y), (0, 1, 0, c.z), (0, 0, 0, 1)))
    if M.to_3x3().determinant() < 0:
        M = M @ Matrix.Diagonal((-1, 1, 1, 1))
    H = z1 - z0
    lam = barwa_l or ('lampa_z' if _strona[-1] < 0 else 'lampa_c')
    with uklad(M):
        x0, x1 = -L / 2 + konce[0], L / 2 - konce[1]
        pud((x0 + x1) / 2, 0, -gl - 5, -gl, x1 - x0, H + 6, 'wnetrze', 0)
        for s in (-1, 1):
            pud((x0 + x1) / 2, s * (H / 2 - 1.2), -gl, -1.6, x1 - x0, 2.4, 'stal', .3)
        N = max(1, round((x1 - x0) / modul))
        w = (x1 - x0) / N
        for i in range(N):
            m0 = x0 + i * w
            pud(m0 + 2, 0, -gl, -1.0, 3.4, H - 1, 'tytan', .5)
            pud(m0 + 2, 0, -1.2, .2, 1.7, H - 5, 'grafit', .3)
            s, t = m0 + 5.5, m0 + w - 1.6
            r = los.random()
            sr, sz = (s + t) / 2, t - s
            if r < okna:
                pud(sr, 0, -gl, -5, sz, H - 6, 'grafit', .7, 1.5)
                rz = max(1, int((H - 11) / 6.5))
                kol = max(2, int(sz / 4.6))
                for j in range(rz):
                    for k in range(kol):
                        if los.random() < .72:
                            pud(s + (k + .5) * sz / kol, (j - (rz - 1) / 2) * 6.5, -5.2, -4.6, 2.5, 2.1,
                                'okno' if los.random() < .8 else 'okno_c', 0)
            elif r < okna + .26:
                pud(sr, 0, -gl, -8, sz, H - 5, 'wnetrze', .5)
                for j in range(3):
                    y = (j - 1) * H * .25
                    walec((s, y, -5.5), (t, y, -5.5), H * .075, ('miedz', 'stal', 'miedz')[j], 8)
                    for k in (.25, .75):
                        walec((s + sz * k - 1.2, y, -5.5), (s + sz * k + 1.2, y, -5.5), H * .1, 'tytan', 8)
            elif r < okna + .48:
                pud(sr, 0, -gl, -5, sz, H - 6, 'grafit', .8, 2)
                pud(sr, H * .1, -5.2, -3, sz * .72, H * .42, 'tytan', .5, 1.6)
                pud(sr - sz * .12, H * .1, -3.1, -2.2, sz * .34, H * .26, 'stal', .3, 1)
                pud(sr, -H * .3, -5.2, -4, sz * .6, 2.4, 'szew', 0)
            else:
                pud(sr, 0, -gl, -6, sz, H - 6, 'szew', .4)
                m = max(3, int(sz / 4.2))
                for k in range(m):
                    pud(s + (k + .5) * sz / m, 0, -6.2, -3, 1.7, H - 9, 'stal', .3)
            if swiatla and i % 3 == 1:
                for k in range(3):
                    pud(s + 3 + 3.6 * k, -H / 2 + 4.2, -2.6, -1.4, 2.2, 1.3, lam if (i // 3) % 2 else 'swiatlo', 0)


# ---------------------------------------------------------------- scena
def kolekcja(n):
    k = bpy.data.collections.get(n)
    if not k:
        k = bpy.data.collections.new(n)
        bpy.context.scene.collection.children.link(k)
    return k


def zapisz_obiekty():
    ile = 0
    for c in CZESCI:
        if not c.f:
            continue
        me = bpy.data.meshes.new(c.nazwa)
        V = np.array(c.v, dtype=np.float64)
        P = np.array(c.pivot, float) if c.pivot else V.mean(0)
        dl = np.fromiter((len(s) for s in c.f), np.int32, len(c.f))
        me.vertices.add(len(V))
        me.vertices.foreach_set('co', (V - P).astype(np.float32).ravel())
        me.loops.add(int(dl.sum()))
        me.loops.foreach_set('vertex_index', np.fromiter((i for s in c.f for i in s), np.int32, int(dl.sum())))
        me.polygons.add(len(dl))
        me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(dl)[:-1]].astype(np.int32))
        maty = list(dict.fromkeys(c.m))
        for m in maty:
            me.materials.append(PALETA[m])
        nr = {m: i for i, m in enumerate(maty)}
        me.polygons.foreach_set('material_index', np.fromiter((nr[m] for m in c.m), np.int32, len(dl)))
        me.polygons.foreach_set('use_smooth', np.array(c.g, dtype=bool))
        me.update(calc_edges=True)
        if me.validate():
            print('poprawiona siatka:', c.nazwa)
        me.set_sharp_from_angle(angle=math.radians(24))
        ob = bpy.data.objects.new(c.nazwa, me)
        ob.location = P
        kolekcja(c.dzial).objects.link(ob)
        ile += int(dl.sum() - 2 * len(dl))
    bpy.context.view_layer.update()
    return ile
