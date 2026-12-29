# -*- coding: utf-8 -*-
"""Narzędzia do składania siatki budowli Terra Nova (wspólne dla modelu głównego i LOD1).

Zasada: każda bryła dokłada ściany do jednej siatki bmesh; wierzchołki są na końcu spawane,
a krawędzie ostre wyznaczane z grup (jedna bryła = jedna grupa wygładzania).
Ściana pionowa A->B ma stronę zewnętrzną po PRAWEJ ręce kierunku A->B (obrys CCW z góry).
"""
import math
import bmesh
from mathutils import Vector


def V(x, y, z):
    return Vector((x, y, z))


def luk(cx, cy, r, a0, a1, n):
    """Punkty łuku (stopnie), n odcinków, razem z końcami."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def odsun(pts, d, zamk=False):
    """Odsunięcie łamanej 2D o d na zewnątrz (w prawo od kierunku), ze ścięciem na styk."""
    P = [Vector((p[0], p[1])) for p in pts]
    n = len(P)
    nor = []
    for i in range(n - (0 if zamk else 1)):
        t = (P[(i + 1) % n] - P[i]).normalized()
        nor.append(Vector((t.y, -t.x)))
    out = []
    for i in range(n):
        if zamk:
            a, b = nor[(i - 1) % n], nor[i % n]
        else:
            a = nor[max(i - 1, 0)]
            b = nor[min(i, n - 2)]
        m = (a + b)
        if m.length < 1e-6:
            m = a.copy()
        m.normalize()
        k = 1.0 / max(m.dot(b), 0.35)
        q = P[i] + m * d * k
        out.append((q.x, q.y))
    return out


def trasa(wez, R=0.6, seg=2):
    """Łamana 3D z zaokrąglonymi kolanami (dla rur)."""
    W = [Vector(p) for p in wez]
    out = [W[0]]
    for i in range(1, len(W) - 1):
        a = (W[i] - W[i - 1]).normalized()
        b = (W[i + 1] - W[i]).normalized()
        phi = math.acos(max(-1.0, min(1.0, a.dot(b))))
        if phi < 1e-3:
            continue
        tl = min(R * math.tan(phi / 2), 0.48 * (W[i] - W[i - 1]).length, 0.48 * (W[i + 1] - W[i]).length)
        rr = tl / math.tan(phi / 2)
        s = W[i] - a * tl
        m = (b - a * a.dot(b)).normalized()
        c = s + m * rr
        for k in range(seg + 1):
            th = phi * k / seg
            out.append(c + (-m * math.cos(th) + a * math.sin(th)) * rr)
    out.append(W[-1])
    return out


# materiały, które same świecą albo przepuszczają światło, więc we wnętrzu zostają sobą
BEZ_WNETRZA = ('w-', 'lampa', 'ladunek', 'szyba', 'szklo', 'okno', 'drzwi', 'pasy', 'plama', 'solar', 'zar', 'woda', 'struga', 'boisko')


class Siatka:
    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.gl = self.bm.faces.layers.int.new('grupa')
        self.mats = []
        self.g = 0
        self.wn = False                                     # wnętrze za szybą: zwykłe materiały dostają przedrostek `w-` (światło z lamp budowli)

    # ---------- podstawy ----------
    def grupa(self):
        self.g += 1
        return self.g

    def mi(self, nazwa):
        if self.wn and not nazwa.startswith(BEZ_WNETRZA):
            nazwa = 'w-' + nazwa
        if nazwa not in self.mats:
            self.mats.append(nazwa)
        return self.mats.index(nazwa)

    def f(self, pts, mat, gl=False, uv=False):
        q = []
        for p in pts:
            p = Vector(p)
            if not q or (p - q[-1]).length > 1e-5:
                q.append(p)
        if len(q) > 1 and (q[0] - q[-1]).length < 1e-5:
            q.pop()
        if len(q) < 3:
            return None
        vs = [self.bm.verts.new(p) for p in q]
        fc = self.bm.faces.new(vs)
        fc.material_index = self.mi(mat)
        fc.smooth = gl
        fc[self.gl] = self.g
        if uv and len(vs) == 4:
            for lp, c in zip(fc.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                lp[self.uv].uv = c
        return fc

    def trojkaty(self):
        return sum(len(f.verts) - 2 for f in self.bm.faces)

    # ---------- bryły ----------
    def sciana(self, A, B, z0, z1, mat, gl=False, uv=False):
        return self.f([(A[0], A[1], z0), (B[0], B[1], z0), (B[0], B[1], z1), (A[0], A[1], z1)], mat, gl, uv)

    def pryzmat(self, poly, z0, z1, mat, gora=None, dol=None, gl=False, pomin=(), maty=None):
        """Obrys CCW wyciągnięty w pionie. maty: {nr krawędzi: materiał}."""
        self.grupa()
        n = len(poly)
        for i in range(n):
            if i in pomin:
                continue
            m = maty.get(i, mat) if maty else mat
            self.sciana(poly[i], poly[(i + 1) % n], z0, z1, m, gl)
        if gora:
            self.grupa()
            self.f([(p[0], p[1], z1) for p in poly], gora)
        if dol:
            self.grupa()
            self.f([(p[0], p[1], z0) for p in reversed(poly)], dol)

    def box(self, x0, x1, y0, y1, z0, z1, mat, gora=None, dol=None, bez=''):
        """bez: litery S E N W (boki, których nie ma) i G (bez góry)."""
        pom = [i for i, k in enumerate('SENW') if k in bez]
        self.pryzmat([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, mat,
                     gora=None if 'G' in bez else (gora or mat), dol=dol, pomin=pom)

    def obox(self, cx, cy, lx, ly, kat, z0, z1, mat, gora=None, dol=None, bez=''):
        c, s = math.cos(math.radians(kat)), math.sin(math.radians(kat))
        poly = [(cx + c * a - s * b, cy + s * a + c * b) for a, b in
                ((-lx / 2, -ly / 2), (lx / 2, -ly / 2), (lx / 2, ly / 2), (-lx / 2, ly / 2))]
        pom = [i for i, k in enumerate('SENW') if k in bez]
        self.pryzmat(poly, z0, z1, mat, gora=None if 'G' in bez else (gora or mat), dol=dol, pomin=pom)

    def obrot(self, cx, cy, prof, n, mat, gl=True, faza=0.0, maty=None):
        """Bryła obrotowa wokół pionu. prof: [(r, z)] od dołu/środka na zewnątrz i w górę."""
        self.grupa()
        A = [faza + 2 * math.pi * i / n for i in range(n + 1)]
        for j in range(len(prof) - 1):
            (r0, z0), (r1, z1) = prof[j], prof[j + 1]
            m = maty[j] if maty else mat
            if r0 < 1e-6 and r1 < 1e-6:
                continue
            plaski = abs(z1 - z0) < 1e-6
            if plaski and (r0 < 1e-6 or r1 < 1e-6):
                r = max(r0, r1)
                pts = [(cx + r * math.cos(a), cy + r * math.sin(a), z0) for a in A[:-1]]
                if r0 < 1e-6:      # od środka na zewnątrz = spód
                    pts.reverse()
                self.f(pts, m, False)
                continue
            for i in range(n):
                c0, s0, c1, s1 = math.cos(A[i]), math.sin(A[i]), math.cos(A[i + 1]), math.sin(A[i + 1])
                self.f([(cx + r0 * c0, cy + r0 * s0, z0), (cx + r0 * c1, cy + r0 * s1, z0),
                        (cx + r1 * c1, cy + r1 * s1, z1), (cx + r1 * c0, cy + r1 * s0, z1)], m, gl and not plaski)

    def rura(self, pts, r, n=6, mat='metal', kap0=False, kap1=False, gl=True, faza=0.0):
        self.grupa()
        P = []
        for p in pts:
            p = Vector(p)
            if not P or (p - P[-1]).length > 1e-4:
                P.append(p)
        if len(P) < 2:
            return
        T = []
        for i in range(len(P)):
            if i == 0:
                t = P[1] - P[0]
            elif i == len(P) - 1:
                t = P[-1] - P[-2]
            else:
                t = (P[i + 1] - P[i]).normalized() + (P[i] - P[i - 1]).normalized()
            T.append(t.normalized())
        t0 = T[0]
        u = Vector((0, 0, 1)).cross(t0) if abs(t0.z) < 0.95 else Vector((1, 0, 0))
        R = []
        for i, (p, t) in enumerate(zip(P, T)):
            u = u - t * u.dot(t)
            u.normalize()
            v = t.cross(u)
            k = 1.0
            if 0 < i < len(P) - 1:
                k = 1.0 / max((P[i + 1] - P[i]).normalized().dot(t), 0.6)
            R.append([p + (u * math.cos(faza + 2 * math.pi * j / n) + v * math.sin(faza + 2 * math.pi * j / n)) * r * k
                      for j in range(n)])
        for i in range(len(R) - 1):
            for j in range(n):
                self.f([R[i][j], R[i][(j + 1) % n], R[i + 1][(j + 1) % n], R[i + 1][j]], mat, gl)
        if kap0:
            self.grupa()
            self.f(list(reversed(R[0])), mat)
        if kap1:
            self.grupa()
            self.f(R[-1], mat)

    def belka(self, p0, p1, w, h=None, mat='rama', kap=False):
        """Graniastosłup prostokątny między dwoma punktami (w: poziomo, h: pionowo / wzdłuż Y dla słupa)."""
        self.grupa()
        p0, p1 = Vector(p0), Vector(p1)
        t = (p1 - p0).normalized()
        h = h or w
        u = Vector((1, 0, 0)) if abs(t.z) > 0.95 else Vector((0, 0, 1)).cross(t).normalized()
        v = t.cross(u).normalized()
        cz = ((-1, -1), (1, -1), (1, 1), (-1, 1))
        r0 = [p0 + u * a * w / 2 + v * b * h / 2 for a, b in cz]
        r1 = [p1 + u * a * w / 2 + v * b * h / 2 for a, b in cz]
        for k in range(4):
            self.f([r0[k], r0[(k + 1) % 4], r1[(k + 1) % 4], r1[k]], mat)
        if kap:
            self.f(list(reversed(r0)), mat)
            self.f(r1, mat)

    def pret(self, p0, p1, r, mat='zloto'):
        """Cienki pręt o przekroju trójkątnym (barierki, drabiny)."""
        self.rura([p0, p1], r, n=3, mat=mat, gl=False, faza=math.pi / 2)

    def pas(self, pts, z0, z1, d0, d1, mat, gora=True, dol=False, konce=True, uv=False, zamk=False, gl=False,
            front=True):
        """Pas przyłożony do ściany biegnącej po łamanej pts; d0..d1 = odsunięcie od ściany."""
        self.grupa()
        I = odsun(pts, d0, zamk)
        O = odsun(pts, d1, zamk)
        n = len(pts)
        for i in range(n if zamk else n - 1):
            j = (i + 1) % n
            if front:
                self.sciana(O[i], O[j], z0, z1, mat, gl, uv)
            if gora:
                self.f([(O[i][0], O[i][1], z1), (O[j][0], O[j][1], z1), (I[j][0], I[j][1], z1), (I[i][0], I[i][1], z1)], mat)
            if dol:
                self.f([(I[i][0], I[i][1], z0), (I[j][0], I[j][1], z0), (O[j][0], O[j][1], z0), (O[i][0], O[i][1], z0)], mat)
        if konce and not zamk:
            self.sciana(I[0], O[0], z0, z1, mat)
            self.sciana(O[-1], I[-1], z0, z1, mat)

    def zebra(self, pts, z0, z1, d, gleb, okres, mat):
        """Okładzina żebrowana (ząbki) wzdłuż łamanej; odsunięta o d, żebra wystają o gleb."""
        self.grupa()
        P = [Vector((p[0], p[1])) for p in pts]
        dl = [(P[i + 1] - P[i]).length for i in range(len(P) - 1)]
        L = sum(dl)
        n = max(2, int(round(L / (okres / 2))))
        if n % 2:
            n += 1
        prev = None
        for k in range(n + 1):
            s = L * k / n
            i = 0
            while i < len(dl) - 1 and s > dl[i]:
                s -= dl[i]
                i += 1
            t = (P[i + 1] - P[i]).normalized()
            nor = Vector((t.y, -t.x))
            q = P[i] + t * s + nor * (d + (gleb if k % 2 else 0.0))
            if prev is not None:
                self.sciana(prev, (q.x, q.y), z0, z1, mat)
            prev = (q.x, q.y)

    def barierka(self, pts, h=1.1, mat='zloto', co=2.8, r=0.07, slupki=True, srodkowa=True):
        P = [Vector(p) for p in pts]
        zamk = (P[0] - P[-1]).length < 1e-4
        for hh in ((h, h * 0.5) if srodkowa else (h,)):      # poręcze: jedna ciągła łamana, naroża ucięte na ukos
            L = [p + V(0, 0, hh) for p in P]
            if zamk:                                         # szew w połowie pierwszego odcinka
                sr = L[0].lerp(L[1], 0.5)
                L = [sr] + L[1:-1] + [L[0], sr]
            self.rura(L, r, n=3, mat=mat, gl=False, faza=math.pi / 2)
        for i, (a, b) in enumerate(zip(P[:-1], P[1:])):
            if slupki:
                n = max(1, int(round((b - a).length / co)))
                for k in range(0 if i == 0 else 1, n + 1):
                    q = a.lerp(b, k / n)
                    self.pret(q, q + V(0, 0, h), r, mat)

    # ---------- zakończenie ----------
    def gotowa(self, nazwa, materialy):
        """Spawa wierzchołki, wyznacza krawędzie ostre, zwraca obiekt Blendera."""
        import bpy
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bm.normal_update()
        for e in bm.edges:
            fs = e.link_faces
            ostra = True
            if len(fs) == 2 and fs[0].smooth and fs[1].smooth and fs[0][self.gl] == fs[1][self.gl]:
                if fs[0].normal.angle(fs[1].normal, 0.0) < math.radians(70):
                    ostra = False
            e.smooth = not ostra
        me = bpy.data.meshes.new(nazwa)
        bm.to_mesh(me)
        for n in self.mats:
            me.materials.append(materialy(n))
        ob = bpy.data.objects.new(nazwa, me)
        return ob
