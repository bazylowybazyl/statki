# -*- coding: utf-8 -*-
"""Poziom „blisko” domów, bloków i sklepów z generatora miasta (`.tmp/blender/generator-budynkow`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/dom_blisko.py -- <katalog wyjścia> tn-pz-44-n-z1 [tn-hz-44-n-z1 …] [ao=0]

Buduje TEN SAM budynek z tego samego ziarna co plik w grze, tylko siatka generatora i kilka jego części mają wersję z bliska: gładkie łuki,
skosy krawędzi, tafle w ramach ze szprosami, słupki i szkło balustrad, sufity loggii, spody balkonów, prawdziwe wentylatory. Pliki generatora
zostają nietknięte: ich tekst jest poprawiany w pamięci przy wczytaniu (`LATKI`). Role, barwy i numery mieszkań liczy ten sam kod co eksporter.
Wynik: `<nazwa>-blisko.glb` (węzeł `blisko`) i kopia JSON-a obok.
"""
import collections
import importlib
import json
import math
import os
import re
import struct
import sys
import time
import types

os.environ['TN_POZIOM'] = '-1'
TU = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(TU, '..', '..', '..'))
GEN = os.path.join(REPO, '.tmp', 'blender', 'generator-budynkow')
EKSPORTER = os.path.join(REPO, '.tmp', 'blender', 'miasto-tn', 'eksport_tn.py')
TN2 = os.path.join(REPO, 'dema', 'budynki-miasta', 'tn2')
sys.path[:0] = [TU, GEN]
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.geometry import tessellate_polygon  # noqa: E402
import tn_detal as D_  # noqa: E402
from tn_blisko import Blisko, segm, uklad  # noqa: E402
import gb  # noqa: E402
from gb import siatka as SI  # noqa: E402

RAMA_G = (0.82, 0.83, 0.85)                                 # grafit w barwie ramy okna generatora (`tn.RAMA`)
Mat = collections.namedtuple('Mat', 'rola barwa par los')
# nazwy z zestawu budowli → role generatora
NAZWY = {'rama': Mat('grafit', (1.0, 1.0, 1.0), None, None), 'metal': Mat('urzadzenia', (1.0, 1.0, 1.0), (1.0, 0.0, 0.0), None), 'zloto': Mat('zloto', (1.0, 1.0, 1.0), None, None),
         'okladzina': Mat('okladzina', (1.0, 0.95, 0.86), None, None), 'okladzina-2': Mat('okladzina', (0.86, 0.82, 0.74), None, None)}
RAMY = {'okno': 1.0, 'okno-biuro': 1.4, 'witryna': 2.4, 'drzwi': 1.2, 'swietlik': 1.2}            # tafle w ramie: rozstaw szprosów, gdy `par` go nie niesie
BEZ_SKOSU = ('swiatlo', 'szklo-czyste', 'zielen', 'szyld', 'ekran', 'neon-cyjan', 'neon-magenta', 'neon-koral', 'neon-zloto', 'para', 'zar')
GLADKIE = ('okladzina', 'wneka', 'grafit', 'dach', 'nawierzchnia', 'meble', 'swiatlo', 'zielen')
SPODY = ('balkony', 'ramy', 'wykusze', 'mosty', 'dach', 'okna', 'parter', 'loggie')               # grupy, których płyty widać od spodu z ulicy


# Stopień oszczędności 0–3. `main` podnosi go, gdy model przekracza limit z powierzchni bryły dalekiej: wieżowiec ma setki balkonów i każdy trójkąt
# balustrady mnoży się przez tysiąc. Zostają sylwetka, liczba słupków widocznych z ulicy i barwy, ubywa ścian, których przy 22 px/m nie widać.
OSZCZ = 0


def gesto(r):
    """Odcinków na ćwierć koła: wspólne dla wszystkich łuków jednego naroża (ściana, dach, balkon), więc bez szczelin."""
    if OSZCZ >= 2:
        return 9
    return 12 * max(1, math.ceil(math.pi / 2 / (2 * math.acos(max(0.0, 1 - 0.010 / max(r, 0.05)))) / 12 - 0.15))


class Most(Blisko):
    """Zestaw budowli (`tn_blisko`, `tn_detal`) rysujący do siatki generatora, w jej bieżącym układzie ściany."""

    def __new__(cls, S):
        return object.__new__(cls)                          # `Ksztalt.__new__` wybiera klasę poziomu bez argumentów

    def __init__(self, S):
        super().__init__()
        self.S = S

    def f(self, pts, mat, gl=False, uv=False, metry=None, nor=None):
        S = self.S
        m = mat if isinstance(mat, Mat) else NAZWY[mat]
        P, ktore = [], []
        for i, p in enumerate(pts):
            p = Vector(p)
            if not P or (p - P[-1]).length > 1e-5:
                P.append(p)
                ktore.append(i)
        if len(P) > 1 and (P[0] - P[-1]).length < 1e-5:
            P.pop(), ktore.pop()
        if len(P) < 3:
            return
        g = Vector((0, 0, 0))
        for a, b in zip(P, P[1:] + P[:1]):
            g += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
        if g.length < 1e-9:
            return
        N = None
        if nor is not None:
            nor = nor if hasattr(nor[0], '__len__') else [nor] * len(pts)
            N = [Vector(nor[i]).normalized() for i in ktore]
            if g.dot(sum(N, Vector((0, 0, 0)))) < 0:
                P.reverse(), N.reverse()
        if self.M is not None:
            P = [self.M @ p for p in P]
            N = N and [(self.M.to_3x3() @ q).normalized() for q in N]
        n = (N and sum(N, Vector((0, 0, 0))).normalized()) or g.normalized()
        t = Vector((1, 0, 0)) if abs(n.z) > 0.9 else Vector((0, 0, 1)).cross(n).normalized()
        b = Vector((0, 1, 0)) if abs(n.z) > 0.9 else n.cross(t)
        u, v = [p.dot(t) for p in P], [p.dot(b) for p in P]
        W, H = max(max(u) - min(u), 1e-6), max(max(v) - min(v), 1e-6)
        # położenie w tafli tylko tam, gdzie materiał je czyta: własne na każdej ścianie nie pozwalałoby wierzchołkom się skleić
        gladka = m.rola in GLADKIE or (m.rola == 'urzadzenia' and (not m.par or m.par[0] < 1.5))
        S.sc([S.wp(p) for p in P], m.rola, um=None if gladka else [((x - min(u)) / W, (y - min(v)) / H) for x, y in zip(u, v)], los=m.los, par=m.par, barwa=m.barwa, nor=N and [S.kier(q) for q in N])


class SiatkaBlisko(SI.Siatka):
    """Zbieracz generatora z wersją z bliska podstawowych brył."""

    def __init__(self):
        super().__init__()
        self.FNOR = []
        self.most = Most(self)
        self.goly = 0                                       # > 0: tafle bez ramy

    def kier(self, n):
        w = self.M.to_3x3() @ Vector(n)
        return (w.x, w.y, w.z)

    def sc(self, idx, mat, um=None, los=None, par=None, barwa=None, gladki=False, nor=None):
        super().sc(idx, mat, um=um, los=los, par=par, barwa=barwa, gladki=gladki)
        self.FNOR.append(nor)

    # ---------------------------------------------------------------- tafle
    def wielokat(self, pts, mat, **kw):
        if mat in RAMY and len(pts) == 4 and not self.goly:
            return self.tafla(pts, mat, **kw)
        super().wielokat(pts, mat, **kw)

    def tafla(self, pts, mat, par=None, **kw):
        """Tafla w grafitowej ramie wysuniętej o 4 cm; szprosy tam, gdzie z daleka rysuje je materiał (`par.z`)."""
        A, B, _, D = (Vector(p) for p in pts)
        u, v = B - A, D - A
        W, H = u.length, v.length
        n = u.cross(v).normalized()
        super().wielokat(pts, mat, par=par, **kw)
        if min(W, H) < 0.34:
            return
        u, v, w = u / W, v / H, min(0.06, 0.09 * min(W, H))
        ile = int(round(par[2])) if par and mat not in ('witryna', 'drzwi') else 0
        ile = max(1, min(ile or round(W / RAMY[mat]), 24))
        P = lambda x, y, z: tuple(A + u * x + v * y + n * z)

        def listwa(x0, x1, y0, y1, g, pion):
            G = dict(barwa=RAMA_G)
            super(SiatkaBlisko, self).wielokat((P(x0, y0, g), P(x1, y0, g), P(x1, y1, g), P(x0, y1, g)), 'grafit', **G)
            # przy oszczędzaniu bez boków od strony muru (chowa je wnęka) i bez boków szprosów
            bok = lambda w_, brzeg: OSZCZ == 0 or (not brzeg and (OSZCZ < 3 or x1 - x0 > 0.05 or not pion))
            if pion:
                if bok(x0, x0 < 1e-6):
                    super(SiatkaBlisko, self).wielokat((P(x0, y1, 0), P(x0, y0, 0), P(x0, y0, g), P(x0, y1, g)), 'grafit', **G)
                if bok(x1, x1 > W - 1e-6):
                    super(SiatkaBlisko, self).wielokat((P(x1, y0, 0), P(x1, y1, 0), P(x1, y1, g), P(x1, y0, g)), 'grafit', **G)
            else:
                if bok(y0, y0 < 1e-6):
                    super(SiatkaBlisko, self).wielokat((P(x0, y0, 0), P(x1, y0, 0), P(x1, y0, g), P(x0, y0, g)), 'grafit', **G)
                if bok(y1, y1 > H - 1e-6):
                    super(SiatkaBlisko, self).wielokat((P(x1, y1, 0), P(x0, y1, 0), P(x0, y1, g), P(x1, y1, g)), 'grafit', **G)
        listwa(0, w, 0, H, 0.04, True)
        listwa(W - w, W, 0, H, 0.04, True)
        listwa(w, W - w, 0, w, 0.04, False)
        listwa(w, W - w, H - w, H, 0.04, False)
        s = w * 0.36
        for i in range(1, ile):
            x = W * i / ile
            listwa(x - s, x + s, w, H - w, 0.026, True)

    # ---------------------------------------------------------------- bryły
    def prost(self, x0, x1, y0, y1, z0, z1, mat, bez='d', mg=None, mf=None, **kw):
        dx, dy, dz = x1 - x0, y1 - y0, z1 - z0
        grupa = self.tagi[self.tag]
        zs = (self.M @ Vector((x0, y0, z0))).z
        if 'd' in bez and zs > 2.4 and grupa in SPODY and dx > 0.5 and dy > 0.5 and mat not in ('swiatlo',):
            bez = bez.replace('d', '')                      # spód płyty: z ulicy patrzy się na balkon od dołu
        if mat in BEZ_SKOSU or mf or min(dx, dy, dz) < (0.05, 0.26, 0.4, 0.4)[OSZCZ] or max(dx, dy, dz) < 0.5 or 'um' in kw:
            return super().prost(x0, x1, y0, y1, z0, z1, mat, bez=bez, mg=mg, mf=mf, **kw)
        m = Mat(mat, kw.get('barwa') or self.barwa, kw.get('par'), kw.get('los'))
        b = 0.045 if mat == 'meble' else 0.02
        self.most.box(x0, x1, y0, y1, z0, z1, m, gora=m._replace(rola=mg) if mg else None, dol=m if 'd' not in bez else None,
                      bez=''.join({'f': 'S', 't': 'N', 'l': 'W', 'p': 'E', 'g': 'G'}[k] for k in bez if k != 'd'), b=min(b, 0.22 * min(dx, dy, dz)))

    def walec(self, p0, p1, r0, mat, n=8, r1=None, czapki='g', gladki=True, faza=0.0, mg=None, **kw):
        r1 = r0 if r1 is None else r1
        R = max(r0, r1)
        if n <= 4 or R < 0.03:
            return super().walec(p0, p1, r0, mat, n=n, r1=r1, czapki=czapki, gladki=gladki, faza=faza, mg=mg, **kw)
        p0, p1 = Vector(p0), Vector(p1)
        os_ = p1 - p0
        if os_.length < 1e-4:
            return
        L = os_.length
        os_.normalize()
        a = os_.cross(Vector((0, 0, 1)) if abs(os_.z) < 0.9 else Vector((1, 0, 0))).normalized()
        b = os_.cross(a)
        n = max(n, segm(R, mn=10, mx=40))
        K = [a * math.cos(2 * math.pi * i / n) + b * math.sin(2 * math.pi * i / n) for i in range(n)]
        if K[0].cross(K[1]).dot(os_) < 0:
            K.reverse()
        st = (r0 - r1) / L
        N = [self.kier((k + os_ * st).normalized()) for k in K]
        D = [self.wp(p0 + k * r0) for k in K]
        G = [self.wp(p1 + k * r1) for k in K] if r1 > 1e-4 else None
        w = None if G else self.wp(p1)
        for i in range(n):
            j = (i + 1) % n
            if G:
                self.sc((D[i], D[j], G[j], G[i]), mat, nor=(N[i], N[j], N[j], N[i]), **kw)
            else:
                self.sc((D[i], D[j], w), mat, nor=(N[i], N[j], N[i]), **kw)
        if G and 'g' in czapki:
            self.sc([self.wp(p1 + k * r1) for k in K], mg or mat, **kw)
        if 'd' in czapki:
            self.sc([self.wp(p0 + k * r0) for k in reversed(K)], mat, **kw)

    def luk_pion(self, cx, cy, r, a0, a1, z0, z1, mat, n=5, do_srodka=False, szyb=None, par=None, **kw):
        """Ściana po łuku z gładką normalną; szkło (`szyb` tafel) dostaje ramę u góry i u dołu oraz słupki na łączeniach."""
        zn = -1.0 if do_srodka else 1.0
        szyb = szyb or (max(1, round(abs(a1 - a0) * r / 1.6)) if mat in RAMY else 0)
        W = abs(a1 - a0) * r

        def pas(R, zd, zg, m, g=n, um=None, **k):
            K = [a0 + (a1 - a0) * i / g for i in range(g + 1)]
            for i in range(g):
                q = [K[i], K[i + 1]]
                pts = [(cx + R * math.cos(t), cy + R * math.sin(t), z) for t, z in ((q[0], zd), (q[1], zd), (q[1], zg), (q[0], zg))]
                nn = [self.kier((zn * math.cos(t), zn * math.sin(t), 0)) for t in (q[0], q[1], q[1], q[0])]
                uu = um and um(i / g, (i + 1) / g)
                if do_srodka:
                    pts, nn, uu = pts[::-1], nn[::-1], uu and uu[::-1]
                self.sc([self.wp(p) for p in pts], m, um=uu, nor=nn, **k)
        if not szyb:
            if mat == 'szklo-czyste' and 0.8 < z1 - z0 < 1.1:           # szkło balustrady po łuku stoi między słupkami jak na prostej
                for i in range(1, max(2, round(W / 1.25))):
                    t = a0 + (a1 - a0) * i / max(2, round(W / 1.25))
                    with self.obrot(t + math.pi / 2, cx + r * math.cos(t), cy + r * math.sin(t)):
                        super().prost(-0.022, 0.022, -0.022, 0.022, z0 - 0.05, z1 - 0.02, 'grafit', bez='dg')
            return pas(r, z0, z1, mat, par=par, **kw)

        def um(u0, u1):                                     # położenie w obrębie swojej tafli
            j = min(szyb - 1, int((u0 + u1) / 2 * szyb))
            return [(u0 * szyb - j, 0.0), (u1 * szyb - j, 0.0), (u1 * szyb - j, 1.0), (u0 * szyb - j, 1.0)]
        n = max(n, round(gesto(r) * abs(a1 - a0) / (math.pi / 2)))      # rzadsza tafla byłaby cięciwą i mur wychodziłby przed nią
        g = szyb * max(1, math.ceil(n / szyb))
        pas(r, z0, z1, mat, g=g, um=um, par=(W / szyb, z1 - z0, 1.0), **kw)
        for zd, zg in ((z0, z0 + 0.06), (z1 - 0.06, z1)):
            pas(r + 0.04 * zn, zd, zg, 'grafit', barwa=RAMA_G)
            z_, up = (zg, 1) if zd == z0 else (zd, -1)
            K = [a0 + (a1 - a0) * i / n for i in range(n + 1)]
            for s, t in zip(K, K[1:]):
                q = [(cx + R * math.cos(k), cy + R * math.sin(k), z_) for R, k in ((r, s), (r + 0.04 * zn, s), (r + 0.04 * zn, t), (r, t))]
                self.most.f(q, Mat('grafit', RAMA_G, None, None), nor=(0, 0, up))
        for i in range(szyb + 1):
            t = a0 + (a1 - a0) * i / szyb
            with self.obrot(t + math.pi / 2, cx + r * math.cos(t), cy + r * math.sin(t)):       # lico słupka patrzy od środka łuku
                h = 0.03 if i in (0, szyb) else 0.022
                super().prost(-h, h, -0.036, 0.0, z0 + 0.06, z1 - 0.06, 'grafit', bez='dgt', barwa=RAMA_G)


# ------------------------------------------------------------------------------------------------ generator z poprawkami w pamięci
LATKI = {
    'tn': [
        ("okl, n=5, y=-0.015):", "okl, n=10, y=-0.015):"),
        ("R = ft + 0.4; n = 5; zt = z0 + ph", "R = ft + 0.4; n = 10; zt = z0 + ph"),
        ("def obrys(B, z, n=6, odsun=0.0):\n", "def obrys(B, z, n=6, odsun=0.0, bliski=True):\n    n = gesto(B.r) if n == 6 else n\n"),
        ("n = 2 if S.daleka else (6, 4, 3)[2 - w.detal]; okl = w.okl;", "n0 = (6, 4, 3)[2 - w.detal]; n = gesto(B.r); okl = w.okl;"),
        ("n = 2 if S.daleka else 6; zc = 0.14;", "n = gesto(r); zc = 0.14;"),
        ("def parapet(S, B, z, otw, typ, w, n=6):\n", "def parapet(S, B, z, otw, typ, w, n=6):\n    n = gesto(B.r)\n"),
        ("okl[0], n=4, barwa=okl[1]); P += [(cx + rr * math.cos(a0 + h2 * i / 4), cy + rr * math.sin(a0 + h2 * i / 4), z + h) for i in range(5)]",
         "okl[0], n=8, barwa=okl[1]); P += [(cx + rr * math.cos(a0 + h2 * i / 8), cy + rr * math.sin(a0 + h2 * i / 8), z + h) for i in range(9)]"),
        ("math.tau, z + 0.31, 'zloto', n=16)", "math.tau, z + 0.31, 'zloto', n=48)"),
        ("S.prost(x - 0.09, x + 0.09, y - 0.09, y + 0.09, zc, zc + 0.85, 'grafit', bez='dg'); lampa(S, x - 0.1, x + 0.1, y - 0.1, y + 0.1, zc + 0.85, zc + 1.0, CIEPLE, 0.6, 0.0)", "lampa_niska(S, x, y, zc)"),
        # prostokątny otwór w murze był większy od zaokrąglonej ramy portalu: w rogach widać było wnętrze bryły
        ("        S.pf(a, a + ft, z0, zt - R, y, 'grafit'); S.pf(b - ft, b, z0, zt - R, y, 'grafit');", "        klin(S, a, zt, R, True, True, okl, y=-0.004); klin(S, b, zt, R, False, True, okl, y=-0.004)\n        S.pf(a, a + ft, z0, zt - R, y, 'grafit'); S.pf(b - ft, b, z0, zt - R, y, 'grafit');"),
        # sufity: kamera nad ulicą patrzy w loggie, podcienie i pod nadproża od dołu
        ("S.pg(a, b, 0.0, gl, zp, 'dach', barwa=(0.42, 0.39, 0.34))", "S.pg(a, b, 0.0, gl, zp, 'dach', barwa=(0.42, 0.39, 0.34)); S.pd(a, b, 0.0, gl, d, 'wneka', barwa=wn, par=pw)"),
        ("S.pg(a, b, 0.0, gl, z0 + 0.15, 'nawierzchnia', barwa=w.posadzka)\n", "S.pg(a, b, 0.0, gl, z0 + 0.15, 'nawierzchnia', barwa=w.posadzka); S.pd(a, b, 0.0, gl, zt, 'wneka', barwa=w.wneka, par=(2.0, 0, 0))\n"),
        ("S.pg(a, b, 0.0, gl, c, osc[0], barwa=osc[1]); szyba(", "S.pg(a, b, 0.0, gl, c, osc[0], barwa=osc[1]); S.pd(a, b, 0.0, gl, d, osc[0], barwa=osc[1]); szyba("),
        ("S.pg(a + ft, b - ft, y, gl, z0 + 0.16, 'nawierzchnia', barwa=w.posadzka)", "S.pg(a + ft, b - ft, y, gl, z0 + 0.16, 'nawierzchnia', barwa=w.posadzka); S.pd(a + ft, b - ft, y, gl, zt - ft, 'grafit')"),
    ],
    # przemysł: kominy, chłodnie, zbiorniki, kule i rury były 10–20-kątne
    'tn_przemysl': [
        ("n = 6 if S.daleka else 12", "n = 32"), ("n = 6 if S.daleka else 10", "n = 24"), ("n = 10 if S.daleka else 20; m = 3 if S.daleka else 7", "n = 64; m = 18"),
        ("    a = (y1 - y0) / 2; c = (y0 + y1) / 2; P = [(y0, z0), (y0, hw)]\n", "    n = max(n, 36) if n >= 10 else n; a = (y1 - y0) / 2; c = (y0 + y1) / 2; P = [(y0, z0), (y0, hw)]\n"),
        ("    P = [(y0, z0), (y0, h - r)]\n", "    n = 12 if n == 4 else n; P = [(y0, z0), (y0, h - r)]\n"),
        ("    if r < 0.03: return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]\n", "    if r < 0.03: return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]\n    n = 12 if n in (3, 4) else n\n"),
        ("    if S.daleka: n = 1\n", "    n = 12 if n in (3, 4) else n\n"),
        ("1 if S.daleka else 3)\n", "10)\n"),
    ],
    'tn_handel': [("n = 2 if S.daleka else 6\n", "n = gesto(B.r)\n")],
    'tn_handel2': [("n = 2 if S.daleka else 6\n", "n = gesto(B.r)\n"), ("w.okl, n=2 if S.daleka else 6, neony=", "w.okl, n=12, neony=")],
}
SZKLO_LUKU = re.compile(r"'okno', n=n, par=\(B\.r \* 1\.57 / n,")
# najmniejsza gęstość brył przemysłowych: pierwsza linia funkcji
GESTOSC = {'kopula': 'n, m = max(n, 32), max(m, 8)', 'kula': 'n, m = max(n, 36), max(m, 18)', 'pierscien': 'n = max(n, 32)', 'plama': 'n = max(n, 32)', 'rura': 'n = max(n, 14)'}


def modul(nazwa):
    """Moduł generatora z poprawionym tekstem; plik na dysku się nie zmienia."""
    p = os.path.join(GEN, 'gb', nazwa + '.py')
    t = open(p, encoding='utf-8').read().replace('\r\n', '\n')
    for a, b in LATKI.get(nazwa, ()):
        if a not in t:
            sys.exit('DOM Error: brak w %s.py: %s' % (nazwa, a[:90]))
        t = t.replace(a, b)
    t = SZKLO_LUKU.sub("'okno', n=n, szyb=n0, par=(B.r * 1.57 / n0,", t)
    for fn, linia in GESTOSC.items() if nazwa == 'tn_przemysl' else ():
        t = re.sub(r'(\ndef %s\(.*\):\n(?:    """(?:.|\n)*?"""\n)?)' % fn, lambda m: m.group(1) + '    ' + linia + '\n', t, count=1)
    m = types.ModuleType('gb.' + nazwa)
    m.__file__, m.__package__ = p, 'gb'
    m.gesto = gesto
    sys.modules['gb.' + nazwa] = m
    setattr(gb, nazwa, m)
    exec(compile(t, p, 'exec'), m.__dict__)
    return m


T = modul('tn')
G1 = (1.0, 1.0, 1.0)


def balustrada(S, w, a, b, y, zp, konce=''):
    """Balustrada z bliska: słupki co metr z okładem, tafle szkła albo listwy między nimi, złota poręcz; murek jak dawniej."""
    t = w.balustrada
    g = 0.03 if t == 'szklo' else (0.14 if t == 'pelna' else 0.05)

    def odc(p, q, r_, s_):
        wx = q - p > s_ - r_
        dl = (q - p) if wx else (s_ - r_)
        if t == 'pelna':
            S.prost(p, q, r_, s_, zp, zp + 0.98, w.okl[0], bez='dg', barwa=w.okl[1])
        else:
            n = max(1, round(dl / (1.25, 1.8, 2.5, 2.5)[OSZCZ]))
            mr = (r_ + s_) / 2 if wx else (p + q) / 2
            for i in range(n + 1):
                k = 0.025 + (dl - 0.05) * i / n
                x, yy = (p + k, mr) if wx else (mr, r_ + k)
                S.prost(x - 0.022, x + 0.022, yy - 0.022, yy + 0.022, zp, zp + 0.98, 'grafit', bez='dg')
            for i in range(n):
                k0, k1 = 0.025 + (dl - 0.05) * i / n + 0.03, 0.025 + (dl - 0.05) * (i + 1) / n - 0.03
                if t == 'szklo':
                    if wx:
                        S.pf(p + k0, p + k1, zp + 0.07, zp + 0.95, mr, 'szklo-czyste')
                    else:
                        S.pp(r_ + k0, r_ + k1, zp + 0.07, zp + 0.95, mr, 'szklo-czyste')
            if t != 'szklo':
                for i in range(4):
                    S.prost(p, q, r_, s_, zp + 0.14 + i * 0.21, zp + 0.18 + i * 0.21, 'grafit', bez='' if not OSZCZ else 'dlp' if wx else 'dft')
        S.prost(p - 0.02, q + 0.02, r_ - 0.02, s_ + 0.02, zp + 0.98, zp + 1.04, 'zloto', bez='' if t != 'pelna' else 'd')
    odc(a, b, y, y + g)
    if 'l' in konce:
        odc(a, a + g, y + g, 0.0)
    if 'p' in konce:
        odc(b - g, b, y + g, 0.0)


def zlota_linia(S, a, b, z, podwojna):
    S.prost(a, b, -0.03, 0.0, z - 0.19, z - 0.02, 'zloto', bez='t')
    if podwojna:
        S.prost(a, b, -0.025, 0.0, z + 0.09, z + 0.16, 'zloto', bez='t')


def klima(S, x, y, z, bok=1.1, h=0.95):
    D_.klimatyzator(S.most, x - bok / 2, x + bok / 2, y - bok / 2, y + bok / 2, z, h, 1)


ZLOTO_LAMPY = Mat('urzadzenia', (1.29, 0.77, 0.17), (1.0, 0.0, 0.0), None)      # `zloto-ciche`: setki pierścieni nie mają świecić jak neon
STAL_LAMPY, LAKIER_LAMPY = Mat('urzadzenia', (0.92, 0.90, 0.88), (1.0, 0.0, 0.0), None), Mat('meble', (0.90, 0.80, 0.665), None, None)


def klosz_z_lamelami(M, x, y, z, r, h, R, barwa, moc, lamele):
    """Szklany walec, skośne lamele, trzy słupki i okrągła czapka: wspólna głowa latarni placowej i niskiej lampy."""
    n, gr = (16, 12, 9, 8)[OSZCZ], NAZWY['rama']
    k = lambda prof, mat=gr, kat=20: M.obrot(x, y, [(q, z + w) for q, w in prof], n, mat, b=0, kat=kat, dokladnie=True)
    k([(r, 0.0), (r, h)], Mat('swiatlo', barwa, (moc, 0.22, 0.4), None))
    for i in range(lamele):
        q = h * (i + 1) / (lamele + 1)
        k([(r, q - 0.006), (R * 0.80, q - 0.010), (r, q)], kat=20)
    for i in range(3):
        a = math.radians(90 + 120 * i)
        with uklad(M, (x + R * 0.72 * math.cos(a), y + R * 0.72 * math.sin(a), 0), math.degrees(a)):
            M.box(-0.0045, 0.0045, -0.004, 0.004, z, z + h, gr, bez='G', b=0)
    k([(r * 0.92, h - 0.0015), (R - 0.004, h - 0.0015), (R, h + 0.002), (R, h + 0.020), (R * 0.90, h + 0.027), (0.0, h + 0.034)], kat=40)


def maszt(S, x, y, z, h=4.4, barwa=T.ZIMNE, moc=1.1):
    """Latarnia placowa z rodziny mebli ulicy (`meble_ulicy.py`): stopa na śrubach, smukły słup ze złotym pierścieniem, szklany walec pod
    czapką. W zwykłym poziomie ten sam kształt wstawia `latarnie_placowe.py`."""
    M, n, gr = S.most, (14, 10, 8, 7)[OSZCZ], NAZWY['rama']
    k = lambda prof, mat=gr, kat=20: M.obrot(x, y, [(q, z + w) for q, w in prof], n, mat, b=0, kat=kat, dokladnie=True)
    k([(0.120, 0.0), (0.120, 0.0125), (0.064, 0.0125)])
    if not OSZCZ:
        D_.sruby(M, [(x + 0.093 * math.cos(a), y + 0.093 * math.sin(a), z + 0.0125) for a in (0.6, 2.17, 3.74, 5.31)], 0.0105, 0.009, STAL_LAMPY)
    k([(0.064, 0.0125), (0.0575, 0.880), (0.050, 0.896)], kat=20)
    k([(0.0520, 0.8960), (0.0520, 0.9040), (0.0470, 0.9045)], ZLOTO_LAMPY)
    k([(0.0470, 0.9045), (0.0360, h - 0.030)])
    k([(0.0360, h - 0.030), (0.0925, h - 0.006), (0.0925, h + 0.004), (0.0800, h + 0.004)], kat=20)
    klosz_z_lamelami(M, x, y, z + h + 0.004, 0.085, 0.296, 0.172, barwa, moc * 1.4, 3 if OSZCZ < 2 else 2)


def lampa_niska(S, x, y, z, moc=0.84):
    """Niska lampa chodnikowa: te same miary co w `meble_ulicy.py`."""
    M, n = S.most, (16, 12, 9, 8)[OSZCZ]
    k = lambda prof, mat=NAZWY['rama'], kat=20: M.obrot(x, y, [(q, z + w) for q, w in prof], n, mat, b=0, kat=kat, dokladnie=True)
    k([(0.094, 0.0), (0.094, 0.010), (0.0765, 0.010), (0.0765, 0.046), (0.0740, 0.048)])
    if not OSZCZ:
        D_.sruby(M, [(x + 0.0855 * math.cos(a), y + 0.0855 * math.sin(a), z + 0.010) for a in (0.52, 2.62, 4.71)], 0.0062, 0.0045, STAL_LAMPY)
    k([(0.0740, 0.048), (0.0740, 0.6880)], LAKIER_LAMPY)
    k([(0.0752, 0.6880), (0.0752, 0.6955)], ZLOTO_LAMPY)
    k([(0.0740, 0.6955), (0.0740, 0.7055), (0.052, 0.7055)])
    klosz_z_lamelami(M, x, y, z + 0.7055, 0.055, 0.1325, 0.0745, T.CIEPLE, moc, 3 if OSZCZ < 2 else 2)


def krzeslo(S, x, y, z, kat):
    """Krzesło: cztery nogi, siedzisko, wygięte oparcie; siedzący patrzy w −Y ramy."""
    with S.obrot(kat, x, y, z):
        for a in (-0.18, 0.18):
            for b, h in ((-0.17, 0.42), (0.19, 0.84)):
                S.pret((a, b, 0.0), (a, b + (0.05 if b > 0 else 0.0), h), 0.014, 'grafit')
        S.most.box(-0.23, 0.23, -0.22, 0.22, 0.42, 0.48, Mat('meble', T.MEBEL, None, None), b=0.0 if OSZCZ >= 2 else 0.02)
        for i in range(3):
            t0, t1 = (i - 1.5) / 3 * 0.5, (i - 0.5) / 3 * 0.5
            y0, y1 = 0.25 - t0 * t0 * 0.35, 0.25 - t1 * t1 * 0.35
            for s in (-1, 1):
                q = [(t0, y0 + s * 0.018, 0.56), (t1, y1 + s * 0.018, 0.56), (t1, y1 + s * 0.018 + 0.03, 0.86), (t0, y0 + s * 0.018 + 0.03, 0.86)]
                S.wielokat(q if s < 0 else q[::-1], 'meble', barwa=T.MEBEL)


def bistro(S, x, y, z, kat=0.0):
    with S.obrot(kat, x, y, z):
        S.walec((0, 0, 0.71), (0, 0, 0.74), 0.42, 'meble', n=16, czapki='gd', barwa=T.MEBEL)
        S.walec((0, 0, 0.02), (0, 0, 0.71), 0.032, 'grafit', n=8, czapki='')
        S.walec((0, 0, 0.0), (0, 0, 0.025), 0.24, 'grafit', n=12)
        for s in (-1, 1):
            krzeslo(S, s * 0.74, 0.0, 0.0, -s * math.pi / 2)


def stol(S, x, y, z, dl, kat=0.0, krzesla=6):
    with S.obrot(kat, x, y, z):
        S.most.box(-dl / 2, dl / 2, -0.5, 0.5, 0.71, 0.76, Mat('meble', T.MEBEL, None, None), b=0.015)
        for s in (-1, 1):
            S.prost(s * (dl / 2 - 0.35) - 0.05, s * (dl / 2 - 0.35) + 0.05, -0.36, 0.36, 0.0, 0.71, 'grafit', bez='dg')
        n = max(1, krzesla // 2)
        for i in range(n):
            for s in (-1, 1):
                krzeslo(S, -dl / 2 + dl * (i + 0.5) / n, s * 0.74, 0.0, 0.0 if s > 0 else math.pi)


T.balustrada, T.zlota_linia, T.klima, T.maszt, T.bistro, T.stol = balustrada, zlota_linia, klima, maszt, bistro, stol
T.lampa_niska = lampa_niska
modul('terranova')
for _n in ('tn_handel', 'tn_handel2', 'tn_przemysl'):
    modul(_n)
gra = importlib.import_module('gb.gra')
gra.Siatka = SiatkaBlisko
from gb import scena  # noqa: E402

# role, barwy i numery lokali: ten sam kod co eksporter domów
_e = open(EKSPORTER, encoding='utf-8').read().replace('\r\n', '\n')
E = {'math': math, 'np': np}
exec(compile(_e[_e.index("PALETA = ("):_e.index("# ---------- 1. budowla generatora")], EKSPORTER, 'exec'), E)
exec(compile(_e[_e.index("def id_zastepczy("):_e.index("# ---------- 3. lod0 i lod1")], EKSPORTER, 'exec'), E)
PALETA, R = E['PALETA'], E['R']
SZYBA = 31


# ------------------------------------------------------------------------------------------------ eksport
def tnij(w, co):
    """Wielokąt [(punkt, normalna, uv, uv modułu)] → kawałki ucięte co `co` metrów wzdłuż X (strona gnie budynek po łuku ulicy)."""
    xs = [q[0][0] for q in w]
    a, b = math.floor(min(xs) / co + 1e-6), math.ceil(max(xs) / co - 1e-6)
    if b - a <= 1 or max(xs) - min(xs) < 1e-6:
        return [w]
    out = []
    for k in range(a, b):
        k_ = w
        for x, zn in ((k * co, 1), ((k + 1) * co, -1)):
            nowy = []
            for p, q in zip(k_, k_[1:] + k_[:1]):
                dp, dq = (p[0][0] - x) * zn, (q[0][0] - x) * zn
                if dp >= -1e-7:
                    nowy.append(p)
                if dp * dq < -1e-12:
                    t = dp / (dp - dq)
                    nowy.append(tuple(tuple(c + (d - c) * t for c, d in zip(s, r)) for s, r in zip(p, q)))
            k_ = nowy
            if len(k_) < 3:
                break
        if len(k_) >= 3:
            out.append(k_)
    return out


def wierzcholki(S, luk):
    """Ściany generatora → tablice wierzchołków umowy tn-1 (pozycja, normalna, uv, uv modułu, barwa, rola, id, par) i trójkąty."""
    W = []
    V = S.V
    gl = {}                                                 # kopuły, kule, rury: ściany `gladki` dzielą wierzchołki, więc normalna to średnia sąsiadów
    for i, f in enumerate(S.F):
        if S.FGL[i] and S.FNOR[i] is None:
            P = [Vector(V[j]) for j in f]
            n = sum(((p - P[0]).cross(q - P[0]) for p, q in zip(P[1:], P[2:])), Vector((0, 0, 0)))
            for j in f:
                gl[j] = gl.get(j, Vector((0, 0, 0))) + n
    for i, f in enumerate(S.F):
        nm = S.mat[S.FM[i]]
        if S.tagi[S.FTAG[i]] in E['POMIN_GRUPY']:
            continue
        P = [V[j] for j in f]
        g = Vector((0, 0, 0))
        for p, q in zip(P, P[1:] + P[:1]):
            g += Vector(((p[1] - q[1]) * (p[2] + q[2]), (p[2] - q[2]) * (p[0] + q[0]), (p[0] - q[0]) * (p[1] + q[1])))
        if g.length < 1e-8:
            continue
        g.normalize()
        if g.z < -0.97 and max(p[2] for p in P) < 2.5:
            continue                                        # płaskie spody tuż nad gruntem
        if nm == 'szklo-czyste':
            w = max((Vector(P[1]) - Vector(P[0])).length, 0.05)
            rola, fid, par, barwa = SZYBA, 0, (w, abs(P[2][2] - P[0][2]) or 0.9, 1.0), T.RAMA
        else:
            rola, fid, par, barwa = E['dane_sciany'](S, i)
        N = S.FNOR[i] or ([tuple(gl[j].normalized()) if gl[j].length > 1e-9 and gl[j].normalized().dot(g) > 0.5 else tuple(g) for j in f] if S.FGL[i] else [tuple(g)] * len(P))
        FUV, FUM = S.FUV[i], S.FUM[i]
        if nm in GLADKIE or (nm == 'urzadzenia' and par[0] < 1.5):      # materiał nie czyta położenia w tafli, więc sąsiednie ściany mogą dzielić wierzchołki
            FUM = [(0.0, 1.0)] * len(P)
            if nm in ('swiatlo', 'meble'):
                FUV = [(0.0, 1.0)] * len(P)
            elif nm in ('grafit', 'urzadzenia'):            # metry z rzutu na oś dominującą, wspólne dla całego boku słupa (jak `uv_metry` eksportera)
                ax = max(range(3), key=lambda q: abs(g[q]))
                FUV = [((p[1], p[2]) if ax == 0 else (p[0], p[2]) if ax == 1 else (p[0], p[1])) for p in P]
        for k in tnij(list(zip(P, N, FUV, FUM)), 4.0) if luk else [list(zip(P, N, FUV, FUM))]:
            tr = [(0, 1, 2)] if len(k) == 3 else ([(0, 1, 2), (0, 2, 3)] if len(k) == 4 else tessellate_polygon([[Vector(q[0]) for q in k]]))
            for t in tr:
                a, b, c = (Vector(k[j][0]) for j in t)
                n = (b - a).cross(c - a)
                if n.length < 1e-9:
                    continue
                for j in (t if n.dot(g) > 0 else reversed(t)):
                    p, nn, uv, um = k[j]
                    W.append((*p, *nn, uv[0], 1 - uv[1], um[0], 1 - um[1], *(min(1.0, c_ * 0.5) for c_ in barwa[:3]), rola, fid, *par[:3]))
    D = np.array(W, np.float64)
    D[:, 3:6] /= np.maximum(np.linalg.norm(D[:, 3:6], axis=1, keepdims=True), 1e-9)
    D[:, :3], D[:, 3:6], D[:, 6:] = np.round(D[:, :3], 4), np.round(D[:, 3:6], 3), np.round(D[:, 6:], 4)
    U, F = np.unique(D, axis=0, return_inverse=True)
    return U, F.reshape(-1, 3)


def zapisz_glb(plik, U, F, ao):
    """Jeden węzeł `blisko` w układzie glTF (+Y w górę), te same atrybuty co pliki gry."""
    n = len(U)
    kol = np.concatenate([U[:, 10:13], ao[:, None]], 1)
    pola = [('POSITION', np.stack([U[:, 0], U[:, 2], -U[:, 1]], 1).astype(np.float32), 5126, 'VEC3'), ('NORMAL', np.stack([U[:, 3], U[:, 5], -U[:, 4]], 1).astype(np.float32), 5126, 'VEC3'),
            ('TEXCOORD_0', U[:, 6:8].astype(np.float32), 5126, 'VEC2'), ('TEXCOORD_1', U[:, 8:10].astype(np.float32), 5126, 'VEC2'),
            ('COLOR_0', np.round(np.clip(kol, 0, 1) * 65535).astype(np.uint16), 5123, 'VEC4'), ('_ROLA', U[:, 13:15].astype(np.float32), 5126, 'VEC2'), ('_PAR', U[:, 15:18].astype(np.float32), 5126, 'VEC3')]
    b, acc, wid, atr = b'', [], [], {}
    for nazwa, t, ct, ty in pola + [('idx', F.astype(np.uint32).reshape(-1, 1), 5125, 'SCALAR')]:
        b += b'\0' * (-len(b) % 4)
        d = np.ascontiguousarray(t).tobytes()
        wid.append(dict(buffer=0, byteOffset=len(b), byteLength=len(d), target=34963 if nazwa == 'idx' else 34962))
        a = dict(bufferView=len(wid) - 1, componentType=ct, count=len(t), type=ty)
        if nazwa == 'POSITION':
            a.update(min=[float(v) for v in t.min(0)], max=[float(v) for v in t.max(0)])
        if nazwa == 'COLOR_0':
            a['normalized'] = True
        if nazwa != 'idx':
            atr[nazwa] = len(acc)
        acc.append(a)
        b += d
    b += b'\0' * (-len(b) % 4)
    j = json.dumps(dict(asset=dict(version='2.0', generator='dom_blisko.py'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name='blisko', mesh=0)],
                        meshes=[dict(name='blisko', primitives=[dict(attributes=atr, indices=len(acc) - 1)])], accessors=acc, bufferViews=wid, buffers=[dict(byteLength=len(b))]), separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    open(plik, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(b), 0x004E4942) + b)


def front(opis):
    """Długość frontu, z jaką wołano generator (`eksport_zestaw.sh`, `eksport_handel.sh`): typy głębokie mają działkę z krat 26 m bez 5,2 m, fabryki całą."""
    if opis['typ'].startswith('f'):
        return opis['rzut'][0]
    m = re.match(r'tn-[a-z]+-(\d+)(x\d+)?-', opis['nazwa'])
    return float(m.group(1)) - 5.2 if m.group(2) else float(m.group(1))


def limit(nazwa):
    """40 tys. trójkątów + 2,8 na m² ścian i dachów bryły dalekiej, najwyżej 240 tys. (ta sama reguła co budowle osobne)."""
    from tn_obraz import czytaj_glb
    (A, idx), = czytaj_glb(os.path.join(TN2, nazwa + '.glb'))['lod1']
    t = np.asarray(A['POSITION'], float)[np.asarray(idx).reshape(-1, 3)]
    return int(min(240000, 40000 + 2.8 * np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1).sum() / 2))


def main():
    global OSZCZ
    arg = sys.argv[sys.argv.index('--') + 1:]
    wy, ao = os.path.abspath(arg[0]), 'ao=0' not in arg
    os.makedirs(wy, exist_ok=True)
    import przelicz_ao
    for nazwa in (a for a in arg[1:] if '=' not in a):
        # dwa procesy na jednej liście: gotowe po chwili zapisanej w `start.txt` się pomija
        zn, gotowy = os.path.join(arg[0], 'start.txt'), os.path.join(arg[0], nazwa + '-blisko.glb')
        if os.path.exists(zn) and os.path.exists(gotowy) and os.path.getmtime(gotowy) > os.path.getmtime(zn):
            continue
        t0 = time.time()
        opis = json.load(open(os.path.join(TN2, nazwa + '.json'), encoding='utf-8'))
        det, lim = (opis.get('budzet') or {}).get('detalGeneratora'), limit(nazwa)
        for OSZCZ in range(4):
            scena.przygotuj(8)
            _, _, S, _ = gra.zbuduj('mieszkalne', front(opis), opis['klasa'], opis['ziarno'], nazwa='dom_blisko', styl=opis['styl'], G=opis.get('G'), detal=det)
            t1 = time.time()
            U, F = wierzcholki(S, bool(opis.get('luk')))
            if len(F) <= lim:
                break
        t2 = time.time()
        a = przelicz_ao.policz(U[:, :3], U[:, 3:6], F, np.round(U[:, 13]).astype(int) % 32, 16) if ao else np.ones(len(U))
        zapisz_glb(os.path.join(wy, nazwa + '-blisko.glb'), U, F, a)
        json.dump(opis, open(os.path.join(wy, nazwa + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        gr = collections.Counter()
        for f, g in zip(S.F, S.FTAG):
            gr[S.tagi[g]] += len(f) - 2
        print('DOM %-24s %6d / %d trójkątów, stopień %d (dziś %d), %6d wierzchołków, budowa %.1f s, siatka %.1f s, światło %.1f s, detal %s | %s' % (
            nazwa, len(F), lim, OSZCZ, opis['lod0']['trojkaty'], len(U), t1 - t0, t2 - t1, time.time() - t2, det, ' '.join('%s %d' % k for k in gr.most_common(14))), flush=True)


main()
