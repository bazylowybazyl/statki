# Zestaw narzędzi siatki dla Żniwiarza, robotów i zakładu stałego. Bez bpy: czyste listy i numpy.
# 1 jednostka = 1 m, +X w przód, +Y w lewo, +Z w górę.
import math
import random
from contextlib import contextmanager

import numpy as np

(GRAFIT, ZOLTY, STAL, CIEMNY, PASY, GASIENICA, TASMA, STOP, ZAR, LAMPA,
 WLEWEK, BETON, POMOST, CZUJNIK) = range(14)

PI = math.pi


def dod(a, b): return (a[0]+b[0], a[1]+b[1], a[2]+b[2])
def ode(a, b): return (a[0]-b[0], a[1]-b[1], a[2]-b[2])
def raz(a, k): return (a[0]*k, a[1]*k, a[2]*k)
def il(a, b): return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
def krz(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def dl(a): return math.sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2])
def mie(a, b, t): return (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t)


def jed(a):
    d = dl(a)
    return (a[0]/d, a[1]/d, a[2]/d) if d > 1e-12 else (0.0, 0.0, 1.0)


def newell(pts):
    x = y = z = 0.0
    a = pts[-1]
    for b in pts:
        x += (a[1]-b[1])*(a[2]+b[2])
        y += (a[2]-b[2])*(a[0]+b[0])
        z += (a[0]-b[0])*(a[1]+b[1])
        a = b
    return jed((x, y, z))


def uklad_osi(d):
    """Dwie osie prostopadłe do kierunku d; pierwsza w miarę pozioma."""
    d = jed(d)
    s = krz((0, 0, 1), d)
    if dl(s) < 1e-4:
        s = (0.0, 1.0, 0.0)
    s = jed(s)
    return s, krz(d, s)


def mac(przes=(0, 0, 0), obrz=0, obry=0, obrx=0, skala=1, lustro=False):
    """Macierz: skala, lustro w Y, obroty X, Y, Z (stopnie), przesunięcie. obry > 0 podnosi oś X."""
    a, b, c = math.radians(obrx), -math.radians(obry), math.radians(obrz)
    X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    M = np.eye(4)
    M[:3, :3] = Z @ Y @ X @ np.diag([skala, -skala if lustro else skala, skala])
    M[:3, 3] = przes
    return M


def afin(f):
    """Liczba, krotka (stała, k1, k2) albo funkcja dwóch zmiennych."""
    if callable(f):
        return f
    if isinstance(f, (tuple, list)):
        return lambda a, b: f[0]+f[1]*a+f[2]*b
    return lambda a, b: f


def wciecie(pts, n, d):
    """Wielokąt odsunięty do środka o d (liczba albo lista na krawędź i → i+1)."""
    k = len(pts)
    ds = d if isinstance(d, (list, tuple)) else [d]*k
    kier = [jed(ode(pts[(i+1) % k], pts[i])) for i in range(k)]
    wn = [krz(n, e) for e in kier]
    out = []
    for i in range(k):
        a, b, d1, d2 = wn[i-1], wn[i], ds[i-1], ds[i]
        c = il(a, b)
        det = 1-c*c
        if det < 1e-5:
            out.append(dod(pts[i], raz(b, max(d1, d2))))
            continue
        al, be = (d1-c*d2)/det, (d2-c*d1)/det
        out.append(dod(pts[i], dod(raz(a, al), raz(b, be))))
    return out


def trojkatuj(pts, n):
    k = len(pts)
    if k == 3:
        return [(0, 1, 2)]
    wkl = False
    for i in range(k):
        e1, e2 = ode(pts[i], pts[i-1]), ode(pts[(i+1) % k], pts[i])
        if il(krz(e1, e2), n) < -1e-7*max(1e-6, dl(e1)*dl(e2)):
            wkl = True
            break
    if not wkl:
        if k == 4:
            return [(0, 1, 2), (0, 2, 3)]
        # zygzak zamiast wachlarza: mniej długich drzazg
        out, a, b = [], 0, k-1
        lewa = True
        while b-a > 1:
            if lewa:
                out.append((a, a+1, b))
                a += 1
            else:
                out.append((a, b-1, b))
                b -= 1
            lewa = not lewa
        return out
    s, t = uklad_osi(n)
    q = [(il(p, s), il(p, t)) for p in pts]

    def pole(a, b, c):
        return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    ix, out = list(range(k)), []
    straz = 0
    while len(ix) > 3 and straz < 400:
        straz += 1
        naj, wyb = -1, None
        for i in range(len(ix)):
            a, b, c = ix[i-1], ix[i], ix[(i+1) % len(ix)]
            A = pole(q[a], q[b], q[c])
            if A <= 1e-9:
                continue
            if any(pole(q[a], q[b], q[j]) >= -1e-9 and pole(q[b], q[c], q[j]) >= -1e-9
                   and pole(q[c], q[a], q[j]) >= -1e-9 for j in ix if j not in (a, b, c)):
                continue
            obw = math.dist(q[a], q[c])
            if wyb is None or obw < naj:
                naj, wyb = obw, i
        if wyb is None:
            break
        out.append((ix[wyb-1], ix[wyb], ix[(wyb+1) % len(ix)]))
        ix.pop(wyb)
    if len(ix) == 3:
        out.append(tuple(ix))
    return out


class Siatka:
    def __init__(self, nazwa, lod):
        self.nazwa, self.lod = nazwa, lod
        self.p, self.n, self.s, self.r, self.c, self.o, self.u, self.w = [], [], [], [], [], [], [], []
        self.t = []
        self.M, self.stos = [np.eye(4)], [0]
        self.cz = self.og = 0
        self.licz, self.etyk = {}, 'inne'
        self.los = random.Random(hash_stale(nazwa))
        self.czesci = []

    # ---- stan
    @contextmanager
    def uklad(self, przes=(0, 0, 0), **kw):
        self.M.append(self.M[self.stos[-1]] @ mac(przes, **kw))
        self.stos.append(len(self.M)-1)
        yield
        self.stos.pop()

    @contextmanager
    def ogniwo(self, cz, og):
        a = self.cz, self.og
        self.cz, self.og = cz, og
        yield
        self.cz, self.og = a

    def czesc(self, nazwa, rodzaj, ogniwa):
        """Nowa część ruchoma; ogniwa: [(środek, oś)] w bieżącym układzie. Zwraca numer w siatce (id globalne nadaje eksport)."""
        self.czesci.append(dict(id=len(self.czesci)+1, nazwa=nazwa, rodzaj=rodzaj, ogniwa=[
            dict(srodek=[round(float(v), 4) for v in self.swiat(s)], os=[round(float(v), 5) for v in self.swiat(o, True)])
            for s, o in ogniwa]))
        return len(self.czesci)

    @contextmanager
    def grupa(self, nazwa):
        a = self.etyk
        self.etyk = nazwa
        yield
        self.etyk = a

    def swiat(self, p, wektor=False):
        M = self.M[self.stos[-1]]
        v = M[:3, :3] @ np.array(p, float)
        if wektor:
            return tuple(v/np.linalg.norm(v))
        return tuple(v+M[:3, 3])

    # ---- zapis
    def _wierz(self, p, n, mat, st, uv, og):
        self.p.append(p)
        self.n.append(n)
        self.s.append(st)
        self.r.append(mat)
        self.c.append(self.cz)
        self.o.append(self.og if og is None else og)
        self.u.append(uv)
        self.w.append(self.stos[-1])
        return len(self.p)-1

    def _troj(self, a, b, c):
        self.t.append((a, b, c))
        self.licz[self.etyk] = self.licz.get(self.etyk, 0)+1

    def wielokat(self, pts, mat, st=0, uv=None, n=None, og=None):
        n = n or newell(pts)
        ix = [self._wierz(p, n, mat, st[i] if isinstance(st, list) else st, uv[i] if uv else (0., 0.),
                          og[i] if isinstance(og, list) else og) for i, p in enumerate(pts)]
        for a, b, c in trojkatuj(pts, n):
            self._troj(ix[a], ix[b], ix[c])

    # ---- wielościan ze sfazowanymi krawędziami
    def bryla(self, V, F, mat, faza=0., pomin=(), maty=None, st=127, gdzie=None):
        """V: punkty, F: pętle indeksów. Orientacja poprawiana znakiem objętości. maty: {ściana: rodzaj}."""
        vol = 0.
        for f in F:
            a = V[f[0]]
            for i in range(1, len(f)-1):
                vol += il(a, krz(V[f[i]], V[f[i+1]]))
        if vol < 0:
            F = [list(reversed(f)) for f in F]
        maty = maty or {}
        nor = [newell([V[i] for i in f]) for f in F]
        if faza <= 0 or self.lod:
            for k, f in enumerate(F):
                if k not in pomin:
                    self.wielokat([V[i] for i in f], maty.get(k, mat), n=nor[k])
            return
        kraw = {}
        for k, f in enumerate(F):
            for i in range(len(f)):
                kraw[(f[i], f[(i+1) % len(f)])] = k
        wst = []
        for k, f in enumerate(F):
            d = []
            for i in range(len(f)):
                a, b = f[i], f[(i+1) % len(f)]
                g = kraw.get((b, a))
                plaska = g is not None and il(nor[k], nor[g]) > 0.985
                d.append(0. if g is None or g in pomin or k in pomin or plaska else faza)
            wst.append(dict(zip(f, wciecie([V[i] for i in f], nor[k], d))))
        for k, f in enumerate(F):
            if k not in pomin:
                self.wielokat([wst[k][i] for i in f], maty.get(k, mat), n=nor[k])
        for (a, b), k in kraw.items():
            g = kraw.get((b, a))
            if g is None or a > b or g in pomin or k in pomin or il(nor[k], nor[g]) > 0.985:
                continue
            q = [wst[k][b], wst[k][a], wst[g][a], wst[g][b]]
            self.wielokat(q, maty.get(k, mat), st)
        # naroża
        for v in range(len(V)):
            sc = [k for k, f in enumerate(F) if v in f]
            if len(sc) < 3 or any(k in pomin for k in sc):
                continue
            kol, k = [sc[0]], sc[0]
            for _ in range(len(sc)):
                f = F[k]
                nast = f[(f.index(v)+1) % len(f)]
                k = kraw.get((nast, v))
                if k is None or k == kol[0]:
                    break
                kol.append(k)
            q = []
            for k in kol:
                p = wst[k][v]
                if not q or dl(ode(p, q[-1])) > 1e-4:
                    q.append(p)
            if len(q) > 1 and dl(ode(q[0], q[-1])) < 1e-4:
                q.pop()
            if len(q) < 3:
                continue
            n = newell(q)
            sr = (0, 0, 0)
            for k in kol:
                sr = dod(sr, nor[k])
            if il(n, sr) < 0:
                q.reverse()
            self.wielokat(q, maty.get(kol[0], mat), st)

    def wyciag(self, os, profil, a, b, mat, faza=0., pomin=(), maty=None):
        """Profil wyciągnięty wzdłuż osi. Współrzędne profilu: x → (y,z), y → (x,z), z → (x,y).
        a, b: liczba albo krotka/funkcja. Ściany: 0…n−1 = krawędzie profilu, 'a' i 'b' = końce."""
        fa, fb = afin(a), afin(b)

        def pt(p, w):
            return {'x': (w, p[0], p[1]), 'y': (p[0], w, p[1]), 'z': (p[0], p[1], w)}[os]
        k = len(profil)
        V = [pt(p, fa(*p)) for p in profil]+[pt(p, fb(*p)) for p in profil]
        F = [[i, (i+1) % k, k+(i+1) % k, k+i] for i in range(k)]
        F += [list(reversed(range(k))), [k+i for i in range(k)]]
        zn = {'a': k, 'b': k+1}
        self.bryla(V, F, mat, faza, {zn.get(i, i) for i in pomin},
                   {zn.get(i, i): m for i, m in (maty or {}).items()})

    def pudlo(self, x0, x1, y0, y1, z0, z1, mat, faza=0., dol=False, maty=None, pomin=()):
        """Prostopadłościan. Ściany: 0 dół, 1 przód (+x), 2 góra, 3 tył, a = y0, b = y1."""
        self.wyciag('y', [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y0, y1, mat, faza,
                    set(pomin) | (set() if dol else {0}), maty)

    def sciety(self, x0, x1, y0, y1, z0, z1, sx, sy, mat, faza=0., maty=None, dol=False, sx2=None):
        """Ostrosłup ścięty: góra cofnięta o sx (przód i tył) i sy (boki)."""
        sx2 = sx if sx2 is None else sx2
        V = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
             (x0+sx2, y0+sy, z1), (x1-sx, y0+sy, z1), (x1-sx, y1-sy, z1), (x0+sx2, y1-sy, z1)]
        F = [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
        self.bryla(V, F, mat, faza, set() if dol else {0}, maty)

    def skrzynia(self, x, y, z, dx, dy, dz, mat, faza=0., **kw):
        self.pudlo(x-dx/2, x+dx/2, y-dy/2, y+dy/2, z, z+dz, mat, faza, **kw)

    def belka(self, p, q, szer, wys, mat, faza=0., konce=True, maty=None):
        """Belka skrzynkowa między punktami; szer w poziomie, wys w pionowej płaszczyźnie belki."""
        s, t = uklad_osi(ode(q, p))
        a, b = szer/2, wys/2
        rog = [(-a, -b), (a, -b), (a, b), (-a, b)]
        V = [dod(e, dod(raz(s, u), raz(t, v))) for e in (p, q) for u, v in rog]
        F = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [3, 2, 1, 0], [4, 5, 6, 7]]
        self.bryla(V, F, mat, faza, set() if konce else {4, 5}, maty)

    def belka_zb(self, p, q, w0, h0, w1, h1, mat, faza=0., konce=True, maty=None):
        """Belka zbieżna: inny przekrój na końcach."""
        s, t = uklad_osi(ode(q, p))
        V = []
        for e, w, h in ((p, w0/2, h0/2), (q, w1/2, h1/2)):
            V += [dod(e, dod(raz(s, u), raz(t, v))) for u, v in ((-w, -h), (w, -h), (w, h), (-w, h))]
        F = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [3, 2, 1, 0], [4, 5, 6, 7]]
        self.bryla(V, F, mat, faza, set() if konce else {4, 5}, maty)

    def dwuteownik(self, p, q, w, h, mat, g=.12):
        """Belka dwuteowa: dwie półki i środnik."""
        s, t = uklad_osi(ode(q, p))
        for k in (-1, 1):
            c = raz(t, k*h*(.5-g/2))
            self.belka(dod(p, c), dod(q, c), w, h*g, mat)
        self.belka(p, q, w*g*1.2, h*(1-2*g), mat, konce=False)

    def pret(self, p, q, r, mat, n=3, og=None):
        """Cienki pręt bez denek, normalne gładkie. og: ogniwo dla (p, q)."""
        s, t = uklad_osi(ode(q, p))
        ix = []
        for k, e in enumerate((p, q)):
            for i in range(n):
                f = 2*PI*(i+.5)/n
                v = dod(raz(s, math.cos(f)), raz(t, math.sin(f)))
                ix.append(self._wierz(dod(e, raz(v, r)), v, mat, 0, (0., 0.), og[k] if og else None))
        for i in range(n):
            j = (i+1) % n
            self._troj(ix[i], ix[j], ix[n+j])
            self._troj(ix[i], ix[n+j], ix[n+i])

    def obrot(self, p, os, profil, n, mat, st=None, uv=False, faza0=0., og=None, luk=None):
        """Bryła obrotowa: profil [(promień, wysokość wzdłuż osi)]. mat / st: jeden albo lista na odcinek.
        Obwód gładki, odcinki profilu płaskie. luk=(a0, a1) w stopniach: wycinek."""
        os = jed(os)
        s, t = uklad_osi(os)
        a0, a1 = (0, 360) if luk is None else luk
        pelny = luk is None
        kat = [math.radians(a0+(a1-a0)*(i+faza0)/n) for i in range(n+(0 if pelny else 1))]
        kie = [dod(raz(s, math.cos(f)), raz(t, math.sin(f))) for f in kat]
        for k in range(len(profil)-1):
            (r0, h0), (r1, h1) = profil[k], profil[k+1]
            m = mat[k] if isinstance(mat, (list, tuple)) else mat
            if m is None:
                continue
            w = (st[k] if isinstance(st, (list, tuple)) else st) or 0
            d = math.hypot(r1-r0, h1-h0)
            if d < 1e-9:
                continue
            nr, nh = (h1-h0)/d, -(r1-r0)/d
            A, B = [], []
            oga = og[k] if isinstance(og, (list, tuple)) else og
            ogb = og[k+1] if isinstance(og, (list, tuple)) else og
            for v in kie:
                nn = dod(raz(v, nr), raz(os, nh))
                A.append(self._wierz(dod(p, dod(raz(v, r0), raz(os, h0))), nn, m, w, (0., 0.), oga) if r0 > 1e-6 else None)
                B.append(self._wierz(dod(p, dod(raz(v, r1), raz(os, h1))), nn, m, w, (0., 0.), ogb) if r1 > 1e-6 else None)
            sr = None
            if r0 <= 1e-6 or r1 <= 1e-6:
                sr = self._wierz(dod(p, raz(os, h0 if r0 <= 1e-6 else h1)), raz(os, 1 if nh > 0 else -1) if abs(nh) > .5 else os,
                                 m, w, (0., 0.), oga)
            for i in range(n):
                j = (i+1) % n if pelny else i+1
                if r0 <= 1e-6:
                    self._troj(sr, B[j], B[i])
                elif r1 <= 1e-6:
                    self._troj(A[i], A[j], sr)
                else:
                    self._troj(A[i], A[j], B[j])
                    self._troj(A[i], B[j], B[i])

    def walec(self, p, q, r, n, mat, r2=None, faza=0., konce=(1, 1), mat_k=None):
        """Walec / stożek z denkami i fazą na krawędziach denek."""
        d = dl(ode(q, p))
        r2 = r if r2 is None else r2
        mk = mat if mat_k is None else mat_k
        if self.lod:
            faza = 0
        pr, m, st = [], [], []
        if konce[0]:
            pr += [(0, 0), (r-faza, 0)]
            m += [mk]
            st += [0]
            if faza:
                m += [mat]
                st += [127]
        pr += [(r, faza if konce[0] else 0), (r2, d-(faza if konce[1] else 0))]
        if not faza and konce[0]:
            pr.pop(1)
        m += [mat]
        st += [0]
        if konce[1]:
            if faza:
                pr += [(r2-faza, d)]
                m += [mat]
                st += [127]
            pr += [(0, d)]
            m += [mk]
            st += [0]
        self.obrot(p, ode(q, p), pr, n, m, st)

    def rura(self, pts, r, n, mat, og=None, karby=0., konce=False, zam=False):
        """Rura po łamanej (gładkie normalne). og: numery ogniw na punkt, karby: względna głębokość żeber węża."""
        k = len(pts)
        prev = None
        ix = []
        for i, p in enumerate(pts):
            # kierunek pierścienia: dwusieczna obu odcinków, niezależnie od ich długości
            d1 = jed(ode(p, pts[i-1])) if i else jed(ode(pts[1], p))
            d2 = jed(ode(pts[i+1], p)) if i < k-1 else d1
            d = jed(dod(d1, d2))
            if prev is None:
                s, t = uklad_osi(d)
            else:
                s = jed(ode(prev, raz(d, il(prev, d))))
                t = krz(d, s)
            prev = s
            # rura o stałej średnicy na załamaniu
            sk = 1.
            if 0 < i < k-1:
                c = il(jed(ode(pts[i+1], p)), jed(ode(p, pts[i-1])))
                sk = 1/max(.55, math.sqrt(max(0.05, (1+c)/2)))
            rr = (r[i] if isinstance(r, (list, tuple)) else r)*(1-(karby if i % 2 else 0))
            kk = jed(ode(pts[min(i+1, k-1)], raz(dod(p, p), .5))) if i < k-1 else d
            zg = jed(ode(kk, raz(d, il(kk, d)))) if sk > 1.001 else None
            pier = []
            for j in range(n):
                f = 2*PI*j/n
                v = dod(raz(s, math.cos(f)), raz(t, math.sin(f)))
                e = raz(v, rr)
                if zg:
                    e = dod(e, raz(zg, il(e, zg)*(sk-1)))
                pier.append(self._wierz(dod(p, e), v, mat, 0, (0., 0.), og[i] if og else None))
            ix.append(pier)
        for i in range(k-1):
            for j in range(n):
                q = (j+1) % n
                self._troj(ix[i][j], ix[i][q], ix[i+1][q])
                self._troj(ix[i][j], ix[i+1][q], ix[i+1][j])
        if konce:
            for i, zw in ((0, True), (k-1, False)):
                pp = [self.p[a] for a in ix[i]]
                self.wielokat(pp[::-1] if zw else pp, mat, og=og[i] if og else None)

    # ---- pancerz
    def plyta(self, pts, gr, mat, faza=.25, bok=True, st=127):
        """Płyta pancerza na płaszczyźnie: wierzch podniesiony o gr, skośne brzegi. pts od zewnątrz przeciw zegarowi."""
        n = newell(pts)
        if self.lod:
            self.wielokat([dod(p, raz(n, gr)) for p in pts], mat, n=n)
            return
        g = [dod(p, raz(n, gr)) for p in wciecie(pts, n, faza)]
        self.wielokat(g, mat, n=n)
        if bok:
            k = len(pts)
            for i in range(k):
                j = (i+1) % k
                self.wielokat([pts[i], pts[j], g[j], g[i]], mat, st)

    def plyty(self, q, us, vs, mat, gr=.45, szp=.35, faza=.22, pomin=(), tlo=GRAFIT):
        """Podział czworokąta q (4 punkty od zewnątrz przeciw zegarowi) na płyty. mat: rodzaj albo funkcja (i, j).
        LOD1 zostawia tylko płyty w barwie innej niż tło, LOD2 żadnych."""
        a, b, c, d = q

        def P(u, v): return mie(mie(a, b, u), mie(d, c, u), v)
        for i in range(len(us)-1):
            for j in range(len(vs)-1):
                if (i, j) in pomin:
                    continue
                m = mat(i, j) if callable(mat) else mat
                if m is None or (self.lod and m == tlo) or self.lod == 2:
                    continue
                w = [P(us[i], vs[j]), P(us[i+1], vs[j]), P(us[i+1], vs[j+1]), P(us[i], vs[j+1])]
                g = gr*(1+.35*self.los.random()) if self.lod == 0 else gr
                self.plyta(wciecie(w, newell(w), szp/2) if szp else w, g, m, faza)

    def podzial(self, n, rozrzut=.35):
        """Nieregularny podział odcinka 0…1 na n części."""
        w = [1+rozrzut*(2*self.los.random()-1) for _ in range(n)]
        s, out = sum(w), [0.]
        for a in w:
            out.append(out[-1]+a/s)
        out[-1] = 1.
        return out

    def poklad(self, x0, x1, y0, y1, z, nx, ny, mat):
        """Płaski pokład podzielony na oczka, żeby AO wierzchołków oddało cienie urządzeń także w LOD1."""
        for i in range(nx):
            for j in range(ny):
                a, b = x0+(x1-x0)*i/nx, x0+(x1-x0)*(i+1)/nx
                c, d = y0+(y1-y0)*j/ny, y0+(y1-y0)*(j+1)/ny
                self.wielokat([(a, c, z), (b, c, z), (b, d, z), (a, d, z)], mat)

    # ---- osprzęt
    def porecz(self, pts, h=1.7, krok=6., mat=ZOLTY, r=.12, zam=False, lekka=False):
        """Barierka: słupki i dwie poręcze (lekka: jedna). LOD1: jedna poręcz, LOD2: nic."""
        if self.lod >= 2:
            return
        pts = list(pts)+([pts[0]] if zam else [])
        g = (0, 0, h)
        for a, b in zip(pts, pts[1:]):
            if self.lod == 1:
                self.pret(dod(a, g), dod(b, g), r*2.4, mat)
                continue
            self.pret(dod(a, g), dod(b, g), r, mat)
            if not lekka:
                self.pret(dod(a, raz(g, .52)), dod(b, raz(g, .52)), r*.75, mat)
            n = max(1, round(dl(ode(b, a))/krok))
            for i in range(n+(1 if b is pts[-1] and not zam else 0)):
                p = mie(a, b, i/n)
                self.pret(p, dod(p, g), r, mat)

    def drabina(self, p, q, bok, mat=ZOLTY, szer=1.3, krok=2.2):
        if self.lod:
            return
        b = raz(jed(bok), szer/2)
        for z in (1, -1):
            self.pret(dod(p, raz(b, z)), dod(q, raz(b, z)), .1, mat)
        n = int(dl(ode(q, p))/krok)
        for i in range(1, n):
            c = mie(p, q, i/n)
            self.pret(ode(c, b), dod(c, b), .09, mat)

    def schody(self, p, q, szer, bok, mat=POMOST, krok=1.1, por=True):
        """Bieg schodów od p do q; bok = kierunek w poprzek."""
        b = raz(jed(bok), szer/2)
        if self.lod == 2:
            return
        if self.lod == 1:
            self.wielokat([ode(p, b), dod(p, b), dod(q, b), ode(q, b)], mat)
            return
        n = max(2, int(abs(q[2]-p[2])/krok))
        pz = (q[0]-p[0], q[1]-p[1], 0)
        for i in range(n):
            a = dod(p, (pz[0]*i/n, pz[1]*i/n, (q[2]-p[2])*(i+1)/n))
            c = dod(a, (pz[0]*1.25/n, pz[1]*1.25/n, 0))
            w = [ode(a, b), dod(a, b), dod(c, b), ode(c, b)]
            if newell(w)[2] < 0:
                w.reverse()
            self.wielokat(w, mat)
        for z in (1, -1):
            u = raz(b, z)
            self.belka(dod(p, u), dod(q, u), .25, .9, GRAFIT, konce=False)
            if por:
                for h in (1.7, .9):
                    self.pret(dod(dod(p, u), (0, 0, h)), dod(dod(q, u), (0, 0, h)), .1, ZOLTY)
                for i in range(int(n/5)+1):
                    c = dod(mie(p, q, i/(int(n/5)+1e-9) if n >= 5 else 0), u)
                    self.pret(c, dod(c, (0, 0, 1.7)), .1, ZOLTY)

    def zaluzja(self, q, n, mat=GRAFIT, tlo=CIEMNY, gl=.5, rama=None):
        """Kratka z lameli na czworokącie q (od zewnątrz, 0→1 wzdłuż lameli)."""
        a, b, c, d = q
        nn = newell(q)
        self.wielokat([dod(p, raz(nn, .08)) for p in q], tlo, n=nn)
        if self.lod == 0:
            for i in range(n):
                t0, t1 = i/n, (i+.75)/n
                w = [dod(mie(a, d, t0), raz(nn, gl)), dod(mie(b, c, t0), raz(nn, gl)),
                     dod(mie(b, c, t1), raz(nn, .1)), dod(mie(a, d, t1), raz(nn, .1))]
                self.wielokat(w, mat)
        if rama is not None and self.lod == 0:
            for p, r in ((a, b), (b, c), (c, d), (d, a)):
                self.belka(dod(p, raz(nn, gl*.6)), dod(r, raz(nn, gl*.6)), gl*1.1, gl*1.3, rama)

    def lampa(self, p, kier, s=1., slup=0.):
        """Reflektor roboczy: obudowa i świecąca szyba w stronę kier."""
        k = jed(kier)
        if slup and self.lod < 2:
            self.pret(ode(p, (0, 0, slup)), p, .16*max(1, s*.6), GRAFIT, 4 if self.lod == 0 else 3)
        a, t = uklad_osi(k)
        w = [dod(dod(p, raz(k, .5*s)), dod(raz(a, x*s), raz(t, y*s))) for x, y in ((-1, -.55), (1, -.55), (1, .55), (-1, .55))]
        if self.lod == 0:
            self.belka(ode(p, raz(k, .5*s)), dod(p, raz(k, .45*s)), 2.3*s, 1.4*s, GRAFIT)
        if newell(w) and il(newell(w), k) < 0:
            w.reverse()
        self.wielokat(w, LAMPA)

    def nit(self, p, os, r, h, mat=STAL):
        """Łeb śruby: sześciokąt."""
        if self.lod == 0:
            self.obrot(p, os, [(r, 0), (r*.92, h), (0, h)], 5, mat, [0, 0])

    def tarcza_osi(self, p, os, r, gr, n=24, mat=STAL, mat2=GRAFIT, sruby=8):
        """Piasta przegubu: stopniowana tarcza ze śrubami."""
        if self.lod:
            self.obrot(p, os, [(r, 0), (r, gr), (0, gr)], max(8, n//2) if self.lod == 1 else 6, [mat2, mat], [0, 0])
            return
        self.obrot(p, os, [(r, 0), (r, gr*.6), (r*.58, gr*.6), (r*.5, gr), (0, gr)], n, [mat2, mat2, mat, mat], [0, 0, 60, 0])
        s, t = uklad_osi(os)
        o = jed(os)
        for i in range(sruby):
            a = 2*PI*i/sruby
            c = dod(p, dod(raz(o, gr*.6), dod(raz(s, r*.86*math.cos(a)), raz(t, r*.86*math.sin(a)))))
            self.nit(c, os, r*.07, gr*.18+.1)

    def silownik(self, a, b, r, og=(None, None), udz=.56, mat=GRAFIT, n=8):
        """Siłownik hydrauliczny od a (cylinder, ogniwo og[0]) do b (tłoczysko, ogniwo og[1]).
        Nasada tłoczyska siedzi w cylindrze z numerem og[0], koniec ma og[1]: przy ruchu tłoczysko się wydłuża."""
        d = jed(ode(b, a))
        D = dl(ode(b, a))
        m = mie(a, b, udz)
        if self.lod == 2:
            return
        if self.lod == 1:
            self.pret(a, m, r, mat, 5, og=(og[0], og[0]))
            self.pret(m, b, r*.62, STAL, 4, og=(og[0], og[1]))
            return
        L = D*udz
        self.obrot(a, d, [(0, -r*.6), (r, -r*.6), (r, L-r*1.6), (r*1.24, L-r*1.5), (r*1.24, L-r*.2), (r*.6, L)], n,
                   [mat, mat, STAL, STAL, STAL], [0, 0, 60, 0, 90], og=og[0])
        self.obrot(ode(m, raz(d, r)), d, [(r*.62, 0), (r*.62, D-L+r)], n, STAL, og=[og[0], og[1]])
        # ucho na końcu
        s, t = uklad_osi(d)
        o1 = self.og
        if og[1] is not None:
            self.og = og[1]
        self.obrot(ode(b, raz(s, r*.8)), s, [(0, 0), (r*1.05, 0), (r*1.05, r*1.6), (0, r*1.6)], 8, STAL, [0, 0, 0])
        self.og = o1

    def kratownica(self, p, q, w, h, n, mat, r=.35, pas=4):
        """Dźwigar kratowy o przekroju w × h. LOD1: rzadszy, LOD2: belka."""
        if self.lod == 2:
            self.belka(p, q, w, h, mat, konce=False)
            return
        s, t = uklad_osi(ode(q, p))
        rog = [dod(raz(s, x*w/2), raz(t, y*h/2)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        if self.lod == 1:
            n = max(2, n//3)
        for c in rog:
            self.pret(dod(p, c), dod(q, c), r*1.3, mat, pas if self.lod == 0 else 3)
        for i in range(n):
            a, b = mie(p, q, i/n), mie(p, q, (i+1)/n)
            for k in range(4):
                c, d = rog[k], rog[(k+1) % 4]
                self.pret(dod(a, c if i % 2 else d), dod(b, d if i % 2 else c), r*.7, mat)
                if self.lod == 0:
                    self.pret(dod(a, c), dod(a, d), r*.6, mat)

    def tasma(self, pts, szer, mat=TASMA, gr=.5, wypukl=0., u0=0., boki=True, krok=None):
        """Pas przenośnika po łamanej w płaszczyźnie pionowej; uv w metrach."""
        d0 = jed(ode(pts[1], pts[0]))
        s = jed(krz((0, 0, 1), d0))
        if krok and self.lod == 0:
            pp = [pts[0]]
            for a, b in zip(pts, pts[1:]):
                n = max(1, round(dl(ode(b, a))/krok))
                pp += [mie(a, b, (i+1)/n) for i in range(n)]
            pts = pp
        u, war = u0, []
        prz = [(-.5, 0), (-.28, wypukl), (.28, wypukl), (.5, 0)] if wypukl and self.lod == 0 else [(-.5, 0), (.5, 0)]
        for i, p in enumerate(pts):
            if i:
                u += dl(ode(p, pts[i-1]))
            war.append((p, u))
        for (a, ua), (b, ub) in zip(war, war[1:]):
            for (y0, z0), (y1, z1) in zip(prz, prz[1:]):
                q = [dod(a, dod(raz(s, y1*szer), (0, 0, z1))), dod(a, dod(raz(s, y0*szer), (0, 0, z0))),
                     dod(b, dod(raz(s, y0*szer), (0, 0, z0))), dod(b, dod(raz(s, y1*szer), (0, 0, z1)))]
                uv = [(ua, y1*szer), (ua, y0*szer), (ub, y0*szer), (ub, y1*szer)]
                if newell(q)[2] < 0:
                    q, uv = q[::-1], uv[::-1]
                self.wielokat(q, mat, uv=uv)

    # ---- wynik
    def wynik(self):
        P, N = np.array(self.p, float), np.array(self.n, float)
        W = np.array(self.w)
        M = np.array(self.M)
        P2 = np.einsum('nij,nj->ni', M[W][:, :3, :3], P)+M[W][:, :3, 3]
        N2 = np.einsum('nij,nj->ni', M[W][:, :3, :3], N)
        N2 /= np.maximum(np.linalg.norm(N2, axis=1, keepdims=True), 1e-9)
        T = np.array(self.t, np.int64)
        zw = np.linalg.det(M[:, :3, :3]) < 0
        f = zw[W[T[:, 0]]]
        T[f] = T[f][:, ::-1]
        # trójkąty bez pola wylatują
        a, b, c = P2[T[:, 0]], P2[T[:, 1]], P2[T[:, 2]]
        pole = np.linalg.norm(np.cross(b-a, c-a), axis=1)
        T = T[pole > 1e-5]
        uz = np.zeros(len(P2), bool)
        uz[T.ravel()] = True
        nr = np.cumsum(uz)-1
        O = np.array(self.o, np.uint8)
        C = np.array(self.c, np.uint8)
        C[O == 0] = 0
        return dict(poz=P2[uz].astype(np.float32), norm=N2[uz].astype(np.float32),
                    starcie=np.array(self.s, np.float32)[uz], rodzaj=np.array(self.r, np.uint8)[uz],
                    czesc=C[uz], ogniwo=O[uz], uv=np.array(self.u, np.float32)[uz], idx=nr[T].astype(np.uint32))


def hash_stale(s):
    h = 2166136261
    for c in s.encode():
        h = (h ^ c)*16777619 & 0xffffffff
    return h


def zaokraglij(pts, R, k=4):
    """Łamana z narożami zaokrąglonymi łukiem o promieniu ~R (k odcinków)."""
    out = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        d1, d2 = min(R, dl(ode(a, b))*.48), min(R, dl(ode(c, b))*.48)
        p, q = dod(b, raz(jed(ode(a, b)), d1)), dod(b, raz(jed(ode(c, b)), d2))
        for i in range(k+1):
            t = i/k
            out.append(dod(dod(raz(p, (1-t)**2), raz(b, 2*t*(1-t))), raz(q, t*t)))
    out.append(pts[-1])
    return out


def splajn(pts, k=4):
    """Catmull-Rom przez punkty; k: podział odcinka (liczba albo lista). Zwraca (punkty, indeks odcinka)."""
    e = [dod(pts[0], ode(pts[0], pts[1]))]+list(pts)+[dod(pts[-1], ode(pts[-1], pts[-2]))]
    out, seg = [], []
    for i in range(1, len(e)-2):
        a, b, c, d = e[i-1], e[i], e[i+1], e[i+2]
        kk = k[i-1] if isinstance(k, (list, tuple)) else k
        for j in range(kk):
            t = j/kk
            out.append(tuple(.5*(2*b[x]+(c[x]-a[x])*t+(2*a[x]-5*b[x]+4*c[x]-d[x])*t*t+(3*b[x]-a[x]-3*c[x]+d[x])*t**3)
                             for x in range(3)))
            seg.append(i-1)
    out.append(pts[-1])
    seg.append(len(pts)-2)
    return out, seg
