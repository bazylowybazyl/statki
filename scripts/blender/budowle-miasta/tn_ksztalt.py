# -*- coding: utf-8 -*-
"""Kształty budowli miasta Terra Nova ponad `tn_siatka.Siatka`: powierzchnie z przekrojów, łuki, bryły ze ściętymi krawędziami.

Osie jak w umowie: 1 j. = 1 m, Z w górę, front = −Y. Każde wywołanie zaczyna nową grupę wygładzania, więc szew między bryłami
zostaje ostry, a wewnątrz bryły normalne są gładkie także na granicy dwóch barw.
Druga warstwa UV („metry”) niesie własne metry płyt tam, gdzie rzut na oś dominującą rozjeżdżałby fugi (łuki, tarcze).
"""
import math
import os
from mathutils import Vector, Matrix
from tn_siatka import Siatka, V, odsun  # noqa: F401  (V i odsun dla skryptów budowli)

RAD = math.pi / 180
# −1: ten sam skrypt budowli składa poziom „blisko” (`zbuduj.py <nazwa> blisko`). Każdy `Ksztalt()` jest wtedy siatką `tn_blisko.Blisko`,
# a funkcje zestawu pytają o `S.poziom`, gdy mają z bliska pokazać coś więcej
POZIOM = int(os.environ.get('TN_POZIOM', '0'))


def gesto(n, ile=3):
    """Liczba odcinków łuku liczonego w skrypcie budowli: na poziomie „blisko” `ile` razy więcej, na zwykłych bez zmian."""
    return n * ile if POZIOM < 0 else n


def gesciej(L, ile=3):
    """Lista stacji (liczb) z dołożonymi pośrednimi na poziomie „blisko”; odcinek nr i ma numery i · ile … i · ile + ile − 1."""
    if POZIOM >= 0:
        return list(L)
    return [a + (b - a) * k / ile for a, b in zip(L, L[1:]) for k in range(ile)] + [L[-1]]


def gladziej(W, ile=3):
    """Wiersze liczb (przekroje bryły) → z bliska gęstsze, po gładkiej krzywej przez te same wiersze."""
    if POZIOM >= 0:
        return list(W)
    kol = [[(i, w[k]) for i, w in enumerate(W)] for k in range(len(W[0]))]
    return [tuple(krzywa(t, i) for t in kol) for i in gesciej(range(len(W)), ile)]


def gladko(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def krzywa(tab, x):
    """Wartość z tabeli [(x, y…)] — krzywa Catmulla–Roma (gładki profil z kilku punktów)."""
    n = len(tab)
    if x <= tab[0][0]:
        return tab[0][1]
    if x >= tab[-1][0]:
        return tab[-1][1]
    i = max(k for k in range(n - 1) if tab[k][0] <= x)
    (x0, y0), (x1, y1) = tab[i], tab[i + 1]
    d = (y1 - y0) / (x1 - x0)
    m0 = d if i == 0 else 0.5 * (d + (y0 - tab[i - 1][1]) / (x0 - tab[i - 1][0]))
    m1 = d if i == n - 2 else 0.5 * (d + (tab[i + 2][1] - y1) / (tab[i + 2][0] - x1))
    if d == 0:
        m0 = m1 = 0
    h = x1 - x0
    t = (x - x0) / h
    return (2 * t ** 3 - 3 * t ** 2 + 1) * y0 + (t ** 3 - 2 * t ** 2 + t) * h * m0 + (-2 * t ** 3 + 3 * t ** 2) * y1 + (t ** 3 - t ** 2) * h * m1


class Ksztalt(Siatka):
    """`self.M` — przekształcenie nakładane na każdy dokładany punkt (część zbudowana w swoim układzie)."""
    poziom = 0

    def __new__(cls):
        if cls is Ksztalt and POZIOM < 0:
            from tn_blisko import Blisko
            return super().__new__(Blisko)
        return super().__new__(cls)

    def __init__(self):
        super().__init__()
        self.M = None
        self.uvm = self.bm.loops.layers.uv.new('metry')

    def f(self, pts, mat, gl=False, uv=False, metry=None):
        if self.M is not None:
            pts = [self.M @ Vector(p) for p in pts]
        fc = super().f(pts, mat, gl, uv is True)
        if fc is not None and isinstance(uv, (list, tuple)) and len(fc.verts) == len(uv):
            for lp, c in zip(fc.loops, uv):
                lp[self.uv].uv = c
        if fc is not None and metry is not None and len(fc.verts) == len(metry):
            for lp, c in zip(fc.loops, metry):
                lp[self.uvm].uv = c
        return fc

    # ---------------------------------------------------------------- powierzchnie z przekrojów
    def loft(self, P, mat, zamk=True, kap0=None, kap1=None, maty=None, gl=True, metry=None):
        """Przekroje P[i][j] (prawoskrętnie wokół kierunku i → i + 1). `maty(i, j)` — materiał pola albo None (pole puste),
        `metry(i, j)` — cztery pary UV w metrach. `kap0` / `kap1` — materiał denka."""
        self.grupa()
        n = len(P[0])
        for i in range(len(P) - 1):
            for j in range(n if zamk else n - 1):
                k = (j + 1) % n
                m = maty(i, j) if maty else mat
                if m is None:
                    continue
                self.f([P[i][j], P[i][k], P[i + 1][k], P[i + 1][j]], m, gl, metry=metry(i, j) if metry else None)
        if kap0:
            self.grupa()
            self.f(list(reversed(P[0])), kap0)
        if kap1:
            self.grupa()
            self.f(P[-1], kap1)

    def toczona(self, prof, n, mat, maty=None, faza=0.0, a0=0.0, a1=360.0, metry=0, gl=True, mv=1.0):
        """Bryła obrotowa wokół Z z profilu [(r, z)]; strona zewnętrzna po prawej od kierunku profilu (dla profilu w górę — na
        zewnątrz). a0…a1 — wycinek [°]. `metry` = m płyt na obwodzie (fugi biegną po łuku i wzdłuż profilu), `mv` — skala metrów wzdłuż profilu."""
        self.grupa()
        pelna = abs(a1 - a0 - 360) < 1e-6
        A = [(faza + a0 + (a1 - a0) * i / n) * RAD for i in range(n + 1)]
        C = [(math.cos(a), math.sin(a)) for a in A]
        s = 0.0
        for j in range(len(prof) - 1):
            (r0, z0), (r1, z1) = prof[j], prof[j + 1]
            ds = math.hypot(r1 - r0, z1 - z0) * mv
            m = maty[j] if maty else mat
            if m is not None and not (r0 < 1e-6 and r1 < 1e-6):
                for i in range(n):
                    k = i + 1
                    c0, c1 = C[i], C[0] if pelna and k == n else C[k]
                    me = None
                    if metry:
                        u0, u1 = metry * i / n, metry * k / n
                        me = [(u0, s), (u1, s), (u1, s + ds), (u0, s + ds)] if r0 > 1e-6 and r1 > 1e-6 else None
                    self.f([(r0 * c0[0], r0 * c0[1], z0), (r0 * c1[0], r0 * c1[1], z0), (r1 * c1[0], r1 * c1[1], z1), (r1 * c0[0], r1 * c0[1], z1)], m, gl, metry=me)
            s += ds
        return A

    def pierscien(self, r0, r1, z, n, mat, a0=0.0, a1=360.0, metry=0):
        """Płaski pierścień (góra). `metry` — płyt na obwodzie."""
        self.toczona([(r1, z), (r0, z)], n, mat, a0=a0, a1=a1, metry=metry, gl=False)

    def posadzka(self, r0, r1, z, n, mat, metry, plamy=()):
        """Pierścień posadzki, na którym nocą leżą plamy światła lamp: [(x, y, promień)]. Pole pod plamą dostaje materiał `plama`
        (za dnia ta sama posadzka z tymi samymi fugami), UV niesie położenie w kwadracie plamy."""
        self.grupa()
        for i in range(n):
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            q = [(r1, a0), (r1, a1), (r0, a1), (r0, a0)]
            P = [V(r * math.cos(a), r * math.sin(a), z) for r, a in q]
            me = [(metry * a / (2 * math.pi), r1 - r) for r, a in q]
            pl = [(cx, cy, R) for cx, cy, R in plamy if min((p - V(cx, cy, z)).length for p in P + [sum(P, V(0, 0, 0)) / 4]) < R]
            if pl:
                cx, cy, R = min(pl, key=lambda s: (sum(P, V(0, 0, 0)) / 4 - V(s[0], s[1], z)).length / s[2])
                self.f(P, 'plama', uv=[(max(0, min(1, (p.x - cx) / (2 * R) + 0.5)), max(0, min(1, (p.y - cy) / (2 * R) + 0.5))) for p in P], metry=me)
            else:
                self.f(P, mat, metry=me)

    def opaska(self, r, z0, z1, d, n, mat, r1=None):
        """Pas wokół bryły obrotowej: wystaje o d, góra i dół fazowane (r — promień dołu, r1 — góry)."""
        r1 = r if r1 is None else r1
        self.toczona([(r - 0.05, z0 - d * 0.6), (r + d, z0), (r1 + d, z1), (r1 - 0.05, z1 + d * 0.6)], n, mat)

    # ---------------------------------------------------------------- bryły
    def skrzynka(self, x0, x1, y0, y1, z0, z1, mat, gora=None, f=0.0, boki=None, spod=None):
        """Prostopadłościan z fazą krawędzi góry i naroży pionowych (f). `boki` — {'S','E','N','W': materiał}, `spod` — materiał dna."""
        b = {**dict(S=mat, E=mat, N=mat, W=mat), **(boki or {})}
        gora = gora or mat
        self.grupa()
        if f <= 0:
            for k, (p, q) in dict(S=((x0, y0), (x1, y0)), E=((x1, y0), (x1, y1)), N=((x1, y1), (x0, y1)), W=((x0, y1), (x0, y0))).items():
                if b[k]:
                    self.sciana(p, q, z0, z1, b[k])
            if gora != 'brak':
                self.f([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], gora)
        else:
            o = [(x0 + f, y0), (x1 - f, y0), (x1, y0 + f), (x1, y1 - f), (x1 - f, y1), (x0 + f, y1), (x0, y1 - f), (x0, y0 + f)]
            m = [b['S'], mat, b['E'], mat, b['N'], mat, b['W'], mat]
            w = [(min(max(x, x0 + f), x1 - f), min(max(y, y0 + f), y1 - f)) for x, y in o]
            otwarta = gora == 'brak'                        # same ściany (pas okien na bryle), bez fazy i dachu
            for i in range(8):
                j = (i + 1) % 8
                if m[i]:
                    self.sciana(o[i], o[j], z0, z1 if otwarta else z1 - f, m[i], True)
                if otwarta:
                    continue
                self.f([(*o[i], z1 - f), (*o[j], z1 - f), (*w[j], z1), (*w[i], z1)], mat, True)
            if not otwarta:
                self.f([(x0 + f, y0 + f, z1), (x1 - f, y0 + f, z1), (x1 - f, y1 - f, z1), (x0 + f, y1 - f, z1)], gora, True)
        if spod:
            self.f([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], spod)

    def lukowa(self, prof, a0, a1, n, mat, maty=None, zaok=0.0, konce=None, zaok_n=3):
        """Bryła na łuku: profil [(r, z)] (przeciwnie do zegara patrząc od strony a1 ku a0: r w prawo, z w górę) przesunięty po
        kącie a0 → a1 [°]. `zaok` [m] — promień zaokrąglenia naroży w rzucie, `konce` — materiał czół."""
        rs = sum(p[0] for p in prof) / len(prof)
        if zaok:
            d = zaok / rs / RAD
            kon = [(d * (1 - math.cos(k * 90 / zaok_n * RAD)), zaok * (1 - math.sin(k * 90 / zaok_n * RAD))) for k in range(zaok_n + 1)]
            P = [(a0 + a, w) for a, w in kon] + [(a0 + d + (a1 - a0 - 2 * d) * i / n, 0.0) for i in range(1, n)] + [(a1 - a, w) for a, w in reversed(kon)]
        else:
            P = [(a0 + (a1 - a0) * i / n, 0.0) for i in range(n + 1)]
        ringi = []
        for a, w in P:
            c, s = math.cos(a * RAD), math.sin(a * RAD)
            ringi.append([V((r + (w if r < rs else -w)) * c, (r + (w if r < rs else -w)) * s, z) for r, z in reversed(prof)])
        n_ = len(prof)
        m2 = (lambda i, j: (maty.get(n_ - 2 - j if j < n_ - 1 else n_ - 1, mat))) if maty else None
        self.loft(ringi, mat, kap0=konce or mat, kap1=konce or mat, maty=m2)

    def tafla(self, pts, mat):
        """Jedna tafla (czworokąt z UV 0…1): dół lewy, dół prawy, góra prawa, góra lewa patrząc z zewnątrz."""
        self.grupa()
        self.f(pts, mat, uv=True)

    def os(self, p0, p1, r0, r1, n, mat, kap0=None, kap1=None):
        """Stożek ścięty między dwoma punktami."""
        p0, p1 = Vector(p0), Vector(p1)
        t = (p1 - p0).normalized()
        u = Vector((0, 0, 1)).cross(t) if abs(t.z) < 0.95 else Vector((1, 0, 0))
        u.normalize()
        v = t.cross(u)
        ring = lambda p, r: [p + (u * math.cos(2 * math.pi * j / n) + v * math.sin(2 * math.pi * j / n)) * r for j in range(n)]
        self.loft([ring(p0, r0), ring(p1, r1)], mat, kap0=kap0, kap1=kap1)

    def zebro(self, wez, szer, wys, mat, zloto=None, linia=0.12):
        """Listwa o przekroju prostokątnym wzdłuż łamanej 3D leżącej w płaszczyźnie pionowej (bez końców); wierzch z dwiema
        cienkimi liniami (`zloto`). Łamana idealnie pionowa ma grzbiet ku +X."""
        P = [Vector(p) for p in wez]
        bok = Vector((0, 0, 1)).cross(P[-1] - P[0])
        pion = bok.length < 1e-4
        bok = Vector((0, 1, 0)) if pion else bok.normalized()
        ringi = []
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            g = Vector((1, 0, 0)) if pion else t.cross(bok)
            if g.z < 0:
                g = -g
            h = szer / 2
            ringi.append([p - bok * h, p - bok * h + g * wys, p - bok * (h - linia) + g * wys, p + bok * (h - linia) + g * wys, p + bok * h + g * wys, p + bok * h])
        kier = (P[1] - P[0]).normalized()
        prawo = (ringi[0][1] - ringi[0][0]).cross(ringi[0][3] - ringi[0][1]).dot(kier) > 0
        if not prawo:
            ringi = [list(reversed(r)) for r in ringi]
        z = zloto or mat
        self.loft(ringi, mat, zamk=False, maty=lambda i, j: z if j in (1, 3) else mat, gl=True)


def obrot_osi(os, kat, srodek=(0, 0, 0)):
    """Obrót o kat [°] wokół osi przez punkt."""
    c = Matrix.Translation(Vector(srodek))
    return c @ Matrix.Rotation(kat * RAD, 4, Vector(os).normalized()) @ c.inverted()
