# -*- coding: utf-8 -*-
"""CZĘŚCI WSPÓLNE MEBLI ULICY (`meble_ulicy.py`, `meble_miejskie.py`): obrysy z zaokrąglonymi rogami, bryły z profilu, rury o zmiennym
promieniu, śruby, kotwy i klapy. Wszystko rysuje do siatki `tn_blisko.Blisko`."""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Matrix, Vector  # noqa: E402,F401
from tn_blisko import tor_lamanej, uklad  # noqa: E402

RAD = math.pi / 180


# ------------------------------------------------------------------------------------------------ pomocnicze
class macierz:
    """Część w dowolnym układzie: `with macierz(S, M):`."""

    def __init__(self, S, M):
        self.S, self.M = S, M

    def __enter__(self):
        self.stare = self.S.M
        self.S.M = self.stare @ self.M if self.stare is not None else self.M
        return self.S

    def __exit__(self, *_):
        self.S.M = self.stare


def zaokr_rogi(poly, R, n=4):
    """Wielokąt CCW z wypukłymi narożami zaokrąglonymi promieniem R (liczba albo lista)."""
    P, w = [Vector(p) for p in poly], []
    for i, p in enumerate(P):
        r = R[i] if hasattr(R, '__len__') else R
        a, b = (P[i - 1] - p), (P[(i + 1) % len(P)] - p)
        la, lb = a.length, b.length
        a, b = a / la, b / lb
        fi = math.acos(max(-1, min(1, a.dot(b))))
        if r <= 0 or fi > math.pi - 0.02:
            w.append(p)
            continue
        t = min(r / math.tan(fi / 2), 0.48 * la, 0.48 * lb)
        r = t * math.tan(fi / 2)
        c = p + (a + b).normalized() * (r / math.sin(fi / 2))
        u, v = p + a * t - c, p + b * t - c
        kat = math.atan2(u.cross(v), u.dot(v))
        for k in range(n + 1):
            q = kat * k / n
            w.append(c + Vector((u.x * math.cos(q) - u.y * math.sin(q), u.x * math.sin(q) + u.y * math.cos(q))))
    return [(q.x, q.y) for q in w]


def prost(x0, x1, y0, y1, r=0.0, n=3):
    p = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return zaokr_rogi(p, r, n) if r else p


def bryla(S, obrys, prof, mat, gora=None, dol=None, kat=50, maty=None):
    """Bryła z obrysu i profilu [(odsunięcie, z)] od dołu do góry; `gora` / `dol` — materiał płaskich pokryw w skrajnych punktach."""
    t = tor_lamanej(obrys, 0, True)
    S.zamiec(t, prof, mat, b=0, kat=kat, maty=maty)
    if gora:
        S.pokrywa(t, prof[-1][0], prof[-1][1], gora)
    if dol:
        S.pokrywa(t, prof[0][0], prof[0][1], dol, False)
    return t


def plyta(S, obrys, z0, z1, mat, b=0.0015, spod=False):
    bryla(S, obrys, [(0, z0), (0, z1 - b), (-b, z1)] if b else [(0, z0), (0, z1)], mat, gora=mat, dol=mat if spod else None, kat=20)


def walec(S, prof, n, mat, x=0.0, y=0.0, faza=0.0, maty=None, kat=40):
    """Bryła obrotowa z podanego profilu [(r, z)] i liczby boków; koniec na osi (r = 0) zamyka się płasko."""
    S.obrot(x, y, prof, n, mat, b=0, kat=kat, faza=faza, maty=maty, metry='tor', dokladnie=True)


def rura_zw(S, P, R, n, mat, bok=(0, 1, 0), kap=(False, False), obwod=None):
    """Rura o zmiennym promieniu po krzywej płaskiej (`bok` — normalna płaszczyzny krzywej). Metry biegną wzdłuż rury."""
    P, bok, k = [Vector(p) for p in P], Vector(bok), len(P)
    kier = [(P[i + 1] - P[i]).normalized() for i in range(k - 1)]
    S.grupa()
    ob, s = [], 0.0
    for i, p in enumerate(P):
        t = kier[0] if i == 0 else kier[-1] if i == k - 1 else (kier[i - 1] + kier[i]).normalized()
        v = t.cross(bok)
        if i:
            s += (p - P[i - 1]).length
        K = [bok * math.cos(2 * math.pi * j / n) + v * math.sin(2 * math.pi * j / n) for j in range(n)]
        ob.append(([p + q * R[i] for q in K], K, s, t))
    m = obwod or 2 * math.pi * max(R)
    for (A, NA, sa, _), (B, NB, sb, _) in zip(ob, ob[1:]):
        for j in range(n):
            i = (j + 1) % n
            S.f([A[j], A[i], B[i], B[j]], mat, nor=[NA[j], NA[i], NB[i], NB[j]], metry=[(m * j / n, sa), (m * (j + 1) / n, sa), (m * (j + 1) / n, sb), (m * j / n, sb)])
    for jest, (A, _, _, t), zn in ((kap[0], ob[0], -1), (kap[1], ob[-1], 1)):
        if jest:
            S.f(A, mat, nor=t * zn)


def luk_xz(x0, z0, R, a1, ile, dalej=0.0):
    """Krzywa w płaszczyźnie XZ: od pionu w (x0, z0) łukiem R o kąt `a1` [°] w stronę +X, potem prosto o `dalej`."""
    P = [(x0 + R * (1 - math.cos(a1 * RAD * k / ile)), 0, z0 + R * math.sin(a1 * RAD * k / ile)) for k in range(ile + 1)]
    if dalej:
        P.append((P[-1][0] + math.sin(a1 * RAD) * dalej, 0, P[-1][2] + math.cos(a1 * RAD) * dalej))
    return P


def ostrze(P, a, b):
    """Promienie zwężające się z długością łuku od a do b."""
    d = [0.0]
    for p, q in zip(P, P[1:]):
        d.append(d[-1] + (Vector(q) - Vector(p)).length)
    return [a + (b - a) * x / d[-1] for x in d]


def leb(S, x, y, z, r, h, mat='stal', n=6, kopula=False):
    """Łeb śruby: sześciokąt z fazą albo soczewka."""
    if kopula:
        walec(S, [(r, z), (r * 0.72, z + h * 0.75), (0, z + h)], n, mat, x, y, kat=80)
    else:
        walec(S, [(r, z), (r, z + h * 0.8), (r * 0.82, z + h), (0, z + h)], n, mat, x, y, kat=20)


def kotwa(S, x, y, z):
    """Kotwa słupa: podkładka, nakrętka, koniec gwintu."""
    walec(S, [(0.026, z), (0.026, z + 0.004), (0.016, z + 0.004)], 14, 'stal', x, y, kat=20)
    walec(S, [(0.0205, z + 0.004), (0.0205, z + 0.021), (0.017, z + 0.024), (0.0115, z + 0.024)], 6, 'stal', x, y, faza=0.3 + 7 * x, kat=20)
    walec(S, [(0.0115, z + 0.024), (0.0115, z + 0.037), (0.009, z + 0.040), (0, z + 0.040)], 10, 'stal', x, y, kat=20)


def klapa(S, r, a, szer, z0, z1, g, mat, rog=0.016, b=0.0022, n=4, m=6, szpara='wneka-cien'):
    """Drzwiczki wygięte po słupie o promieniu r, środek na kierunku `a` [°]: ciemna szpara dookoła, klapa ze skosem i zaokrąglonymi rogami."""
    def obrys(szer, z0, z1, rog):
        s = [-szer / 2 + rog - rog * math.cos(90 * RAD * k / n) for k in range(n + 1)] + [-szer / 2 + rog + (szer - 2 * rog) * k / m for k in range(1, m)]
        s += [szer / 2 - rog + rog * math.sin(90 * RAD * k / n) for k in range(n + 1)]
        f = [max(0.0, rog - math.sqrt(max(0.0, rog ** 2 - max(0.0, rog - (q + szer / 2), rog - (szer / 2 - q)) ** 2))) for q in s]
        return s, [z0 + q for q in f], [z1 - q for q in f]

    def w(s, z, rr):
        fi = a * RAD + s / r
        return (rr * math.cos(fi), rr * math.sin(fi), z)
    S.grupa()
    kier = lambda s: (math.cos(a * RAD + s / r), math.sin(a * RAD + s / r), 0.0)
    if szpara:                                               # pas ciemnej szczeliny 5 mm wokół klapy
        s, zd, zg = obrys(szer + 0.010, z0 - 0.005, z1 + 0.005, rog + 0.005)
        for i in range(len(s) - 1):
            S.f([w(s[i], zd[i], r + 0.0006), w(s[i + 1], zd[i + 1], r + 0.0006), w(s[i + 1], zg[i + 1], r + 0.0006), w(s[i], zg[i], r + 0.0006)], szpara, nor=[kier(s[i]), kier(s[i + 1]), kier(s[i + 1]), kier(s[i])])
    s, zd, zg = obrys(szer, z0, z1, rog)
    s2, zd2, zg2 = obrys(szer - 2 * b, z0 + b, z1 - b, rog - b)
    for i in range(len(s2) - 1):
        S.f([w(s2[i], zd2[i], r + g), w(s2[i + 1], zd2[i + 1], r + g), w(s2[i + 1], zg2[i + 1], r + g), w(s2[i], zg2[i], r + g)], mat, nor=[kier(s2[i]), kier(s2[i + 1]), kier(s2[i + 1]), kier(s2[i])],
            metry=[(s2[i], zd2[i]), (s2[i + 1], zd2[i + 1]), (s2[i + 1], zg2[i + 1]), (s2[i], zg2[i])])
    A = list(zip(s, zd)) + list(zip(reversed(s), reversed(zg)))
    B = list(zip(s2, zd2)) + list(zip(reversed(s2), reversed(zg2)))
    for i in range(len(A)):
        j = (i + 1) % len(A)
        d = Vector((A[j][0] - A[i][0], A[j][1] - A[i][1]))
        if d.length < 1e-6:
            continue
        n_ = Vector((d.y, -d.x)).normalized()
        q = Vector(kier((A[i][0] + A[j][0]) / 2))
        bok = (Vector((-q.y, q.x, 0)) * n_.x + Vector((0, 0, n_.y))).normalized()
        S.f([w(*A[i], r), w(*A[j], r), w(*A[j], r + g - b), w(*A[i], r + g - b)], mat, nor=tuple(bok))
        S.f([w(*A[i], r + g - b), w(*A[j], r + g - b), w(*B[j], r + g), w(*B[i], r + g)], mat, nor=[tuple(bok), tuple(bok), tuple(q), tuple(q)])


def front(y):
    """Układ ściany frontowej w płaszczyźnie y: X w prawo, Y w górę, Z ku patrzącemu (−Y)."""
    return Matrix(((1, 0, 0, 0), (0, 0, -1, y), (0, 1, 0, 0), (0, 0, 0, 1)))


def plaskownik(S, os_, x, w, g, mat, n=5, R=0.05, b=0.0015):
    """Płaskownik szerokości w (wzdłuż X) i grubości g gięty po łamanej (y, z) z łukami R."""
    P = [Vector(p) for p in os_]
    K = [P[0]]
    for i in range(1, len(P) - 1):
        a, c = (P[i - 1] - P[i]), (P[i + 1] - P[i])
        la, lc = a.length, c.length
        a, c = a / la, c / lc
        fi = math.acos(max(-1, min(1, a.dot(c))))
        t = min(R / math.tan(fi / 2), 0.45 * la, 0.45 * lc)
        rr = t * math.tan(fi / 2)
        sr = P[i] + (a + c).normalized() * (rr / math.sin(fi / 2))
        u, v = P[i] + a * t - sr, P[i] + c * t - sr
        kat = math.atan2(u.cross(v), u.dot(v))
        K += [sr + Vector((u.x * math.cos(kat * k / n) - u.y * math.sin(kat * k / n), u.x * math.sin(kat * k / n) + u.y * math.cos(kat * k / n))) for k in range(n + 1)]
    K.append(P[-1])
    m = len(K)
    T = [(K[i + 1] - K[i]).normalized() for i in range(m - 1)]
    N = []
    for i in range(m):
        q = T[0] if i == 0 else T[-1] if i == m - 1 else (T[i - 1] + T[i]).normalized()
        sk = 1 / max(0.7, q.dot(T[min(i, m - 2)]))
        N.append(Vector((q.y, -q.x)) * sk)
    S.grupa()
    d, h = w / 2, g / 2
    s = 0.0
    for i in range(m - 1):
        a, c, na, nc = K[i], K[i + 1], N[i], N[i + 1]
        L = (c - a).length
        for zn in (-1, 1):
            q = lambda p, nn, o: (o, p.x + nn.x * h * zn, p.y + nn.y * h * zn)
            nor = [(0, na.x * zn, na.y * zn), (0, na.x * zn, na.y * zn), (0, nc.x * zn, nc.y * zn), (0, nc.x * zn, nc.y * zn)]
            S.f([q(a, na, x - d + b), q(a, na, x + d - b), q(c, nc, x + d - b), q(c, nc, x - d + b)], mat, nor=nor, metry=[(-d, s), (d, s), (d, s + L), (-d, s + L)])
            # bok płaskownika ze skosem krawędzi
            o = x + zn * d
            p_ = lambda p, nn, k: (o, p.x + nn.x * (h - b) * k, p.y + nn.y * (h - b) * k)
            S.f([p_(a, na, -1), p_(a, na, 1), p_(c, nc, 1), p_(c, nc, -1)], mat, nor=(zn, 0, 0))
            if b:
                for k in (-1, 1):
                    e = lambda p, nn: (o - zn * b, p.x + nn.x * h * k, p.y + nn.y * h * k)
                    S.f([p_(a, na, k), p_(c, nc, k), e(c, nc), e(a, na)], mat, nor=[(zn, 0, 0), (zn, 0, 0), (0, nc.x * k, nc.y * k), (0, na.x * k, na.y * k)])
        s += L
    for i, zn in ((0, -1), (m - 1, 1)):
        t = T[0] if i == 0 else T[-1]
        S.f([(x - d, K[i].x + N[i].x * h, K[i].y + N[i].y * h), (x + d, K[i].x + N[i].x * h, K[i].y + N[i].y * h), (x + d, K[i].x - N[i].x * h, K[i].y - N[i].y * h), (x - d, K[i].x - N[i].x * h, K[i].y - N[i].y * h)], mat, nor=(0, t.x * zn, t.y * zn))


def listwa(S, y, z, kat, dl, w, g, mat, n=2, r=0.007):
    """Listwa wzdłuż X: przekrój z zaokrąglonymi krawędziami, czoła ze skosem; `kat` — obrót przekroju wokół X, wierzch w (y, z)."""
    c, s = math.cos(kat * RAD), math.sin(kat * RAD)
    ob = zaokr_rogi([(-w / 2, -g), (w / 2, -g), (w / 2, 0), (-w / 2, 0)], r, n) if n else [(-w / 2, -g), (w / 2, -g), (w / 2, 0), (-w / 2, 0)]
    S.wyciagnij(ob, (-dl / 2, y, z), (dl / 2, y, z), (0, c, s), (0, -s, c), mat, kap0=mat, kap1=mat, b=0.003 if n else 0)


def szyba(S, a, b, z0, z1, n, detal, paski=(), uchwyty=True):
    """Pionowa tafla 12 mm między punktami `a` i `b` (na podłodze), widoczna z obu stron; `n` — normalna. Z bliska szlifowany brzeg, mleczne
    `paski` na wysokości wzroku i punktowe uchwyty."""
    a, b, n = Vector(a), Vector(b), Vector(n)
    for zn in (1, -1):
        o = n * 0.006 * zn
        p, q = (a + o, b + o) if zn > 0 else (b + o, a + o)
        S.grupa()
        S.f([(p.x, p.y, z0), (q.x, q.y, z0), (q.x, q.y, z1), (p.x, p.y, z1)], 'szyba', uv=True, nor=n * zn)
    if not detal:
        return
    t = (b - a).normalized()
    S.grupa()
    for (p, q), nn in (((a, a), -t), ((b, b), t)):           # szlifowany brzeg tafli
        S.f([(*(p - n * 0.006).xy, z0), (*(p + n * 0.006).xy, z0), (*(p + n * 0.006).xy, z1), (*(p - n * 0.006).xy, z1)], 'izolator', nor=tuple(nn))
    S.f([(*(a - n * 0.006).xy, z1), (*(b - n * 0.006).xy, z1), (*(b + n * 0.006).xy, z1), (*(a + n * 0.006).xy, z1)], 'izolator', nor=(0, 0, 1))
    for h in paski:
        for zn in (1, -1):
            o = n * 0.0085 * zn
            S.f([(*(a + o + t * 0.03).xy, h), (*(b + o - t * 0.03).xy, h), (*(b + o - t * 0.03).xy, h + 0.026), (*(a + o + t * 0.03).xy, h + 0.026)], 'lakier', nor=tuple(n * zn))
    for s in (0.05, (b - a).length - 0.05) if uchwyty else ():
        for h in (z0 + 0.22, z1 - 0.22) if z1 - z0 > 1.2 else (z0 + 0.13, z1 - 0.13):
            for zn in (1, -1):
                with uklad(S, a + t * s + n * 0.006 * zn + Vector((0, 0, h)), os=n * zn):
                    walec(S, [(0.026, 0.0), (0.026, 0.006), (0.022, 0.009), (0.0, 0.009)], 12, 'stal', kat=20)
