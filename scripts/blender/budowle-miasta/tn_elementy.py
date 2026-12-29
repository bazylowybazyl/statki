# -*- coding: utf-8 -*-
"""ZESTAW ELEMENTÓW budowli miasta Terra Nova: plac z murkiem i pylonami wjazdu, budynek o obłych narożach, okna, bramy, portal
wejścia, wentylatory, rury, kanał energii, transformator, świetlik. Jeden zestaw dla wszystkich budowli, żeby wyglądały jak rodzina.

Każda funkcja bierze `S` (Ksztalt) i `lod` (0 — z bliska, 1 — bryła daleka). `M` — układ elementu (domyślnie działka). Ściana w układzie
elementu patrzy na −Y. Części ruchome i punkty zgłaszają się same do `B` (Budowla), tylko z poziomu 0.
"""
import functools
import math
from mathutils import Matrix, Vector
import tn_zielen
from tn_blisko import segm
from tn_siatka import odsun, trasa
from tn_ksztalt import POZIOM, RAD, Ksztalt, V, gesciej, gesto, gladziej  # noqa: F401  (trzy ostatnie dla skryptów budowli)

ID = Matrix.Identity(4)
ZP = 0.3                                                    # wierzch placu
T = lambda x, y, z=0: Matrix.Translation((x, y, z))
Rz = lambda a: Matrix.Rotation(a * RAD, 4, 'Z')


def z_bliska(fn):
    """Element ma dokładniejsze wykonanie w `tn_elementy_blisko` (ta sama nazwa i wywołanie) dla poziomu „blisko”; `zwykla` — zawsze to."""
    @functools.wraps(fn)
    def element(S, *a, **k):
        if S.poziom < 0:
            import tn_elementy_blisko
            return getattr(tn_elementy_blisko, fn.__name__)(S, *a, **k)
        return fn(S, *a, **k)
    element.zwykla = fn
    return element


# ------------------------------------------------------------------------------------------------ rzut 2D i listwy
def obly(x0, x1, y0, y1, r, n=3):
    """Prostokąt o obłych narożach, CCW od prawego dolnego."""
    P, n = [], max(n, segm(r, 90)) if POZIOM < 0 else n
    for cx, cy, a0 in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        P += [(cx + r * math.cos((a0 + 90 * k / n) * RAD), cy + r * math.sin((a0 + 90 * k / n) * RAD)) for k in range(n + 1)]
    return P


@z_bliska
def wzdluz(S, pts, prof, mat, maty=None, zamk=False, konce=None, gl=True):
    """Listwa: profil [(d, z)] (d — na zewnątrz, w prawo od biegu; przeciwnie do zegara, gdy d w prawo, z w górę) wzdłuż łamanej 2D."""
    n_ = len(prof)
    O = {d: odsun(pts, d, zamk) if abs(d) > 1e-9 else list(pts) for d in {p[0] for p in prof}}
    P = [[V(O[d][i][0], O[d][i][1], z) for d, z in reversed(prof)] for i in range(len(pts))]
    if zamk:
        P.append(P[0])
    m2 = (lambda i, j: maty.get(n_ - 2 - j if j < n_ - 1 else n_ - 1, mat)) if maty else None
    S.loft(P, mat, maty=m2, kap0=None if zamk else konce, kap1=None if zamk else konce, gl=gl)


def pas_sciany(S, pts, z0, z1, d, mat, zamk=False, spod=True):
    """Płaski pas przyłożony do ściany, wystaje o d (góra i dół zamknięte)."""
    wzdluz(S, pts, [(0, z0), (d, z0), (d, z1), (0, z1)], mat, maty={0: mat if spod else None, 3: None}, zamk=zamk, konce=mat, gl=False)


# ------------------------------------------------------------------------------------------------ plac
def pylon(S, lod, x, y, zn, h=5.4, z=0.0, swiatlo=-1):
    """Biały żagiel przy wjeździe ze złotym szczytem; pasek światła od strony drogi. `zn` — po której stronie wjazdu."""
    rz = lambda zz, a, b, dy: [V(x + sx * a, y + dy + sy * b, zz) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
    S.loft([rz(z - 0.3, 0.42, 0.95, 0), rz(z + 1.4, 0.40, 0.85, 0), rz(z + h, 0.26, 0.42, 0.42)], 'lakier', gl=False)
    S.loft([rz(z + h, 0.30, 0.46, 0.42), rz(z + h + 0.22, 0.30, 0.46, 0.44)], 'zloto', kap1='zloto', gl=False)
    if not lod:
        S.loft([rz(z + 1.6, 0.13, 0.86, -0.03), rz(z + h - 0.5, 0.11, 0.49, 0.30)], 'lampa-cicha', maty=lambda i, j: 'lampa-cicha' if j == 3 else ('rama' if j != 1 else None), gl=False)


@z_bliska
def latarnia(S, lod, x, y, kat=0, h=6.6):
    """Latarnia placu: smukły biały słup z wysięgnikiem w stronę −Y (obrót `kat`), lampa świeci w dół. Plama leży pod głowicą."""
    S.M = T(x, y) @ Rz(kat)
    if lod:
        S.belka(V(0, 0, ZP), V(0, -0.4, h + 0.3), 0.26, 0.26, 'lakier')
        S.skrzynka(-0.34, 0.34, -2.9, -0.4, h + 0.18, h + 0.38, 'lampa', gora='rama', spod='lampa', boki=dict(S=None, E=None, W=None, N=None))
        S.M = None
        return
    S.toczona([(0.3, ZP), (0.3, ZP + 0.5), (0.13, ZP + 0.7)], 5, 'rama')
    S.belka(V(0, 0, ZP), V(0, 0, h), 0.2, 0.2, 'lakier')
    S.belka(V(0, 0.1, h - 0.05), V(0, -2.3, h + 0.35), 0.24, 0.16, 'rama', kap=True)
    S.skrzynka(-0.34, 0.34, -2.9, -1.3, h + 0.18, h + 0.38, 'lampa', gora='rama', spod='lampa')
    S.M = None


def plac(S, B, lod, dl, gl, wjazdy=(), r=4.5, plamy=(), oczko=6.5, h=1.25, mat='nawierzchnia', lampki=11.0, omin=(), latarnie=()):
    """Posadzka z obłymi narożami w oczkach (cień przy ścianach, nocne plamy światła [(x, y, promień)]), murek ze złotą linią
    i lampkami, przerwy od frontu `wjazdy` [(x0, x1)] z pylonami. `omin` — prostokąty bez posadzki (x0, x1, y0, y1),
    `latarnie` [(x, y, kąt, promień)] — słupy z własną plamą. Każda plama musi mieć widoczne źródło: lampę, drzwi albo bramę."""
    plamy = list(plamy) + [(x + 2.1 * math.sin(a * RAD), y - 2.1 * math.cos(a * RAD), R) for x, y, a, R in latarnie]
    for x, y, a, _ in latarnie:
        latarnia(S, lod, x, y, a)
    for i, (a, b, R) in enumerate(plamy):
        for a2, b2, R2 in plamy[:i]:
            if math.hypot(a - a2, b - b2) < (R + R2) * 0.92 and not lod:
                print('!! plamy światła (%.0f, %.0f) i (%.0f, %.0f) nachodzą na siebie' % (a, b, a2, b2))
    X, Y = dl / 2 - 0.15, gl / 2 - 0.15
    nx, ny = (max(2, round(2 * X / oczko)), max(2, round(2 * Y / oczko))) if not lod else (2, 2)
    S.grupa()
    dx, dy = 2 * X / nx, 2 * Y / ny
    for i in range(nx):
        for j in range(ny):
            x0, x1, y0, y1 = -X + i * dx, -X + (i + 1) * dx, -Y + j * dy, -Y + (j + 1) * dy
            if any(x0 >= a - 1e-6 and x1 <= b + 1e-6 and y0 >= c - 1e-6 and y1 <= d + 1e-6 for a, b, c, d in omin):
                continue
            P = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            rog = {(0, 0): 0, (nx - 1, 0): 1, (nx - 1, ny - 1): 2, (0, ny - 1): 3}.get((i, j))
            if rog is not None and r < min(dx, dy):
                cx, cy = (X - r) * (1 if rog in (1, 2) else -1), (Y - r) * (1 if rog in (2, 3) else -1)
                m = 3 if S.poziom >= 0 else segm(r, 90)
                luk = [(cx + r * math.cos((180 + rog * 90 + 90 * k / m) * RAD), cy + r * math.sin((180 + rog * 90 + 90 * k / m) * RAD)) for k in range(m + 1)]
                P = P[:rog] + luk + P[rog + 1:]
            q = [V(x, y, ZP) for x, y in P]
            sr = V((x0 + x1) / 2, (y0 + y1) / 2, ZP)
            bliskie = [] if lod else [(a, b, R) for a, b, R in plamy if abs(sr.x - a) < R + dx / 2 and abs(sr.y - b) < R + dy / 2]
            if bliskie:
                a, b, R = min(bliskie, key=lambda s: math.hypot(sr.x - s[0], sr.y - s[1]) / s[2])
                kw = lambda t: max(0.0, min(1.0, t / (2 * R) + 0.5))
                S.f(q, 'plama', uv=[(kw(p.x - a), kw(p.y - b)) for p in q])
            else:
                S.f(q, mat)
    # murek: łamana CCW od prawego brzegu ostatniego wjazdu dookoła do lewego brzegu pierwszego
    ob = obly(-X, X, -Y, Y, r, 2 if lod else 4)
    prof = [(-0.85, 0.0), (0.0, 0.0), (0.0, h - 0.2), (-0.2, h), (-0.65, h), (-0.85, h - 0.2)]
    if lod:
        prof = [(-0.85, 0.0), (0.0, 0.0), (0.0, h), (-0.85, h)]
    maty = {0: None, 1: 'lakier'}
    wj = sorted(wjazdy)
    if not wj:
        odc = [(ob, True)]
    else:
        lewy = [p for p in ob if p[0] < 0 and p[1] < -Y + r + 1e-6]
        reszta = [p for p in ob if p not in lewy]
        odc = [([(wj[-1][1], -Y)] + reszta + lewy + [(wj[0][0], -Y)], False)]
        odc += [([(a[1], -Y), (b[0], -Y)], False) for a, b in zip(wj, wj[1:])]
    for L, zamk in odc:
        wzdluz(S, L, prof, 'lakier', maty=maty, zamk=zamk, konce='lakier')
        if lod:
            continue
        pas_sciany(S, L, h * 0.52, h * 0.52 + 0.16, 0.08, 'zloto', zamk=zamk, spod=False)
        # lampki na murku w równych odstępach
        q = L + ([L[0]] if zamk else [])
        dlug = [math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(q, q[1:])]
        suma = sum(dlug)
        ile = max(1, round(suma / lampki))
        for k in range(ile if zamk else ile - 1):
            s = suma * (k + (0.5 if zamk else 1)) / ile
            for (a, b), d in zip(zip(q, q[1:]), dlug):
                if s <= d:
                    break
                s -= d
            t = Vector((b[0] - a[0], b[1] - a[1])).normalized()
            c = Vector(a) + t * s + Vector((-t.y, t.x)) * 0.425
            S.M = T(c.x, c.y) @ Matrix.Rotation(math.atan2(t.y, t.x), 4, 'Z')
            S.skrzynka(-0.28, 0.28, -0.22, 0.22, h, h + 0.26, 'lampa-cicha')
            S.M = None
    for a, b in wj:
        for x, zn in ((a - 0.1, -1), (b + 0.1, 1)):
            pylon(S, lod, x, -Y + 0.95, zn)
        if not lod:
            S.skrzynka(a + 0.45, b - 0.45, -Y + 0.1, -Y + 0.9, ZP - 0.2, ZP + 0.1, 'pasy', boki=dict(S='beton', N='beton', E=None, W=None))


# ------------------------------------------------------------------------------------------------ budynek, okna, świetliki
@z_bliska
def budynek(S, lod, x0, x1, y0, y1, z1, z0=ZP, r=1.5, f=0.8, attyka=0.45, mat='okladzina', dach='dach', n=3, wneka=0.3):
    """Bryła o obłych narożach z miękką krawędzią dachu, attyką i połacią niżej. Zwraca obrys (CCW)."""
    ob = obly(x0, x1, y0, y1, r, 1 if lod else n)
    S.loft([[V(*p, z) for p in ob] for z in (z0, z1 - f)], mat)
    if lod:
        w = odsun(ob, -f, True)
        S.loft([[V(*p, z1 - f) for p in ob], [V(*p, z1) for p in w]], mat, kap1=dach)
        return ob
    prog = [(0, z1 - f), (-f * 0.3, z1 - f * 0.3), (-f, z1), (-f - attyka, z1)]
    S.loft([[V(*p, z) for p in (odsun(ob, d, True) if d else ob)] for d, z in prog], mat)
    w = odsun(ob, -f - attyka, True)
    S.grupa()
    S.loft([[V(*p, z1) for p in w], [V(*p, z1 - wneka) for p in w]], mat, kap1=dach, gl=False)
    return ob


@z_bliska
def bryla_obrysu(S, lod, ob, z1, swiatlo=None, z0=ZP, mat='lakier', dach='dach'):
    """Budynek o dowolnym obrysie (CCW): cokół, gładka ściana, złota linia, miękka krawędź dachu z linią światła `swiatlo` widoczną
    z góry (kształt budynku nocą). Zwraca (obrys połaci, wysokość połaci)."""
    ring = lambda d, z: [V(*p, z) for p in (odsun(ob, d, True) if d else ob)]
    if lod:
        S.loft([ring(0, z0), ring(0, z1 - 0.5), ring(-0.7, z1)], mat)
    else:
        S.loft([ring(0.1, z0), ring(0.1, z0 + 0.4)], 'rama')
        S.loft([ring(0, z0 + 0.4), ring(0, z1 - 0.75), ring(-0.22, z1 - 0.22), ring(-0.72, z1), ring(-0.8, z1)], mat)
        S.loft([ring(0.05, z1 - 1.05), ring(0.05, z1 - 0.89)], 'zloto', gl=False)
        S.loft([ring(-1.16, z1), ring(-1.16, z1 - 0.4)], mat, gl=False)
    h = 0.03 if lod else 0.0
    S.loft([ring(-0.7 if lod else -0.8, z1 + h), ring(-1.16, z1 + h)], swiatlo or mat, gl=False)
    wew, zd = odsun(ob, -1.16, True), z1 if lod else z1 - 0.4
    if dach:
        S.grupa()
        S.f([V(*p, zd) for p in wew], dach)
    return wew, zd


@z_bliska
def wstega(S, lod, pts, z0, z1, mat='okno', luz=0.06):
    """Wstęga okien po łamanej (strona zewnętrzna po prawej): każdy odcinek to jedna tafla w ciemnej ramie."""
    for a, b in zip(pts, pts[1:]):
        a, b = V(*a, 0), V(*b, 0)
        t = (b - a).normalized()
        nr = V(t.y, -t.x, 0)
        q = lambda p, d, z: p + nr * d + V(0, 0, z)
        if not lod:
            S.grupa()
            e = t * 0.02                                    # zakładka: na obłym murze między ramami zostawałaby biała szpara
            S.f([q(a, 0.06, z0 - 0.18) - e, q(b, 0.06, z0 - 0.18) + e, q(b, 0.06, z1 + 0.18) + e, q(a, 0.06, z1 + 0.18) - e], 'rama')
        g = t * (0.0 if lod else luz)
        S.tafla([q(a, 0.13, z0) + g, q(b, 0.13, z0) - g, q(b, 0.13, z1) - g, q(a, 0.13, z1) + g], mat)


def podziel(a, b, n):
    """Punkty odcinka a → b w n równych częściach, razem z końcami."""
    return [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]


@z_bliska
def okna(S, lod, a, b, z0, z1, n, mat='okno', rama=0.16, M=None, gzyms=None):
    """Pas n tafli na ścianie a → b (strona zewnętrzna po prawej): ciemna rama jako jedno tło, tafle 0,1 m przed nią."""
    S.M = M
    A, C = Vector(a), Vector(b)
    L = (C - A).length
    t = (C - A) / L
    p = lambda s, z, d: V(A.x + t.x * s + t.y * d, A.y + t.y * s - t.x * d, z)
    if lod:
        S.tafla([p(0, z0, 0.1), p(L, z0, 0.1), p(L, z1, 0.1), p(0, z1, 0.1)], mat)
        S.M = None
        return
    pas_sciany(S, [a, b], z0 - rama, z1 + rama, 0.08, 'rama')
    w = (L - rama * (n + 1)) / n
    for i in range(n):
        s0 = rama + i * (w + rama)
        S.tafla([p(s0, z0, 0.18), p(s0 + w, z0, 0.18), p(s0 + w, z1, 0.18), p(s0, z1, 0.18)], mat)
    if gzyms:
        wzdluz(S, [a, b], [(0, z1 + rama), (gzyms, z1 + rama), (gzyms, z1 + rama + 0.16), (0, z1 + rama + 0.22)], 'zloto', maty={3: None}, konce='zloto', gl=False)
    S.M = None


@z_bliska
def tafle_kolo(S, r, z0, z1, n, mat, M=None, r1=None, luz=0.05, a0=0.0, a1=360.0, pomin=()):
    """Pierścień n OSOBNYCH tafli (stykające się tafle eksport skleiłby w jedną); `r1` — promień góry, `luz` — część pola na słupek."""
    S.M = M
    r1 = r if r1 is None else r1
    for i in range(n):
        if i in pomin:
            continue
        a, b = [(a0 + (a1 - a0) * (i + u) / n) * RAD for u in (luz, 1 - luz)]
        S.tafla([V(r * math.cos(a), r * math.sin(a), z0), V(r * math.cos(b), r * math.sin(b), z0), V(r1 * math.cos(b), r1 * math.sin(b), z1), V(r1 * math.cos(a), r1 * math.sin(a), z1)], mat)
    S.M = None


def pasek(S, pts, w, mat='zloto', d=0.12):
    """Płaska wstążka szerokości w wzdłuż łamanej leżącej w płaszczyźnie pionowej, uniesiona o d (cienkie linie na kopułach)."""
    P = [Vector(p) for p in pts]
    bok = Vector((0, 0, 1)).cross(P[-1] - P[0]).normalized()
    na = Vector((max(P, key=lambda p: p.x * p.x + p.y * p.y).x, max(P, key=lambda p: p.x * p.x + p.y * p.y).y, 0)).normalized()
    r, kier = [], None
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        g = t.cross(bok)
        s = g.x * na.x + g.y * na.y                         # na zewnątrz bryły, także na spodzie kielicha
        g = g if (s if abs(s) > 0.15 else g.z) > 0 else -g
        r.append([p + g * d - bok * w / 2, p + g * d + bok * w / 2])
        kier = kier or g
    if (r[0][1] - r[0][0]).cross(r[1][0] - r[0][0]).dot(kier) < 0:
        r = [list(reversed(q)) for q in r]
    S.loft(r, mat, zamk=False)


def pletwa(S, M, kat, zs, ri, ro, h0=0.5, h1=0.25, f=0.12, mat='lakier'):
    """Przypora masztu albo nogi: białe boki, ciemny grzbiet ze złotymi krawędziami. `ri(z)`, `ro(z)` — promień bryły i grzbietu."""
    S.M = (M or ID) @ Rz(kat)
    P = []
    for i, z in enumerate(zs):
        h = h0 + (h1 - h0) * i / (len(zs) - 1)
        a, b = ri(z) - 0.25, ro(z)
        P.append([V(a, -h * 1.3, z), V(b - f, -h, z), V(b, -h + f, z), V(b, h - f, z), V(b - f, h, z), V(a, h * 1.3, z)])
    S.loft(P, mat, zamk=False, maty=lambda i, j: {1: 'zloto', 2: 'rama', 3: 'zloto'}.get(j, mat))
    S.M = None


def swietlik(S, lod, x0, x1, y0, y1, z, h=0.9, M=None, n=1):
    """Świetlik dachowy: daszek z dwóch rzędów tafli na ciemnej podstawie (grzbiet wzdłuż X)."""
    S.M = M
    ys = (y0 + y1) / 2
    if not lod:
        S.skrzynka(x0 - 0.15, x1 + 0.15, y0 - 0.15, y1 + 0.15, z, z + 0.25, 'rama', gora='rama')
    zb = z + (0.35 if not lod else 0.1)
    for i in range(1 if lod else n):
        a, b = x0 + (x1 - x0) * i / (1 if lod else n) + 0.08, x0 + (x1 - x0) * (i + 1) / (1 if lod else n) - 0.08
        S.tafla([V(a, y0, zb), V(b, y0, zb), V(b, ys - 0.05, zb + h), V(a, ys - 0.05, zb + h)], 'szklo-hali')
        S.tafla([V(b, y1, zb), V(a, y1, zb), V(a, ys + 0.05, zb + h), V(b, ys + 0.05, zb + h)], 'szklo-hali')
    S.grupa()
    for x, k in ((x0, 1), (x1, -1)):
        P = [V(x, y1, zb - 0.1), V(x, y0, zb - 0.1), V(x, ys, zb + h)]
        S.f(P if k > 0 else list(reversed(P)), 'rama')
    S.M = None


# ------------------------------------------------------------------------------------------------ bramy, wejścia
def brama(S, B, lod, nr, xc, y, w, h, M=None, okres=140, glebia=3.2, pole=3.2, numer=True):
    """Brama w ścianie patrzącej na −Y (`y` — lico ściany): wnęka z lampą, skrzydło chowane w podłogę (`ruch_brama_<nr>`),
    złota krawędź nadproża, pole z pasami przed progiem."""
    M = M or ID
    S.M = M
    xl, xr, zg = xc - w / 2, xc + w / 2, ZP + h
    if lod:
        S.grupa()
        S.f([V(xl, y - 0.1, ZP), V(xr, y - 0.1, ZP), V(xr, y - 0.1, zg), V(xl, y - 0.1, zg)], 'metal')
        S.M = None
        return
    g = 0.42
    for a, b in ((xl - g, xl), (xr, xr + g)):
        S.skrzynka(a, b, y - 0.34, y + 0.05, ZP, zg, 'rama', gora='brak')
    S.skrzynka(xl - g, xr + g, y - 0.34, y + 0.05, zg, zg + g, 'rama', spod='rama')
    S.skrzynka(xl - g - 0.06, xr + g + 0.06, y - 0.42, y - 0.3, zg + g - 0.14, zg + g + 0.06, 'zloto', gora='zloto', spod='zloto')
    S.skrzynka(xc - w * 0.3, xc + w * 0.3, y - 0.52, y - 0.34, zg + 0.08, zg + 0.24, 'lampa', spod='lampa')
    # skrzydło: panel z przetłoczeniami, zjeżdża w dół o wysokość otworu
    P = Ksztalt()
    P.M = M
    P.skrzynka(xl, xr, y - 0.16, y, ZP, zg, 'metal', gora='metal')
    for k in range(4):
        z = ZP + h * (k + 0.5) / 4
        P.skrzynka(xl + 0.25, xr - 0.25, y - 0.26, y - 0.16, z - h * 0.075, z + h * 0.075, 'rama' if k == 2 else 'metal')
    B.dodaj(0, 'ruch_brama_%d' % nr, P)
    B.ruch('ruch_brama_%d' % nr, 'przesuw', M @ V(xc, y, ZP), M.to_3x3() @ V(0, 0, -1), okres=okres, zakres=round(h + 0.05, 3), postoj=0.4, cien=False, opis='Brama zjeżdża w podłogę i po chwili wraca.')
    if pole:
        S.tafla([V(xl - 0.2, y - 0.5 - pole, ZP + 0.1), V(xr + 0.2, y - 0.5 - pole, ZP + 0.1), V(xr + 0.2, y - 0.5, ZP + 0.1), V(xl - 0.2, y - 0.5, ZP + 0.1)], 'pasy')
    B.punkt('M_wjazd_%d' % nr, M @ V(xc, y - 1.5, ZP), M.to_3x3() @ V(0, -1, 0), szerokosc=w, wysokosc=round(h, 2))
    S.M = None


def otwor_bramy(S, x0, x1, y, z0, z1, bramy, mat='okladzina', glebia=3.2):
    """Ściana frontu (patrzy na −Y) z prawdziwymi otworami bram [(xc, w, h)]: pola ściany wokół otworów i ciemne wnęki za nimi."""
    S.grupa()
    # podział na wysokości nadproża: cień przy ościeżach rozchodzi się równo, bez pasów między polami ściany
    g = ZP + max(h for _, _, h in bramy)
    x, brzegi = x0, [x0]
    for xc, w, h in sorted(bramy):
        a, b = xc - w / 2, xc + w / 2
        S.f([V(x, y, z0), V(a, y, z0), V(a, y, g), V(x, y, g)], mat)
        if ZP + h < g:
            S.f([V(a, y, ZP + h), V(b, y, ZP + h), V(b, y, g), V(a, y, g)], mat)
        x = b
        brzegi += [a, b]
    S.f([V(x, y, z0), V(x1, y, z0), V(x1, y, g), V(x, y, g)], mat)
    for a, b in zip(brzegi, brzegi[1:] + [x1]):
        S.f([V(a, y, g), V(b, y, g), V(b, y, z1), V(a, y, z1)], mat)
    for xc, w, h in bramy:
        a, b, g, e = xc - w / 2, xc + w / 2, ZP + h, y + glebia
        S.grupa()
        S.f([V(a, y, ZP + 0.02), V(b, y, ZP + 0.02), V(b, e, ZP + 0.02), V(a, e, ZP + 0.02)], 'rama')
        S.f([V(a, e, ZP), V(b, e, ZP), V(b, e, g), V(a, e, g)], 'okladzina-3')
        S.f([V(a, y, ZP), V(a, e, ZP), V(a, e, g), V(a, y, g)], 'rama')
        S.f([V(b, e, ZP), V(b, y, ZP), V(b, y, g), V(b, e, g)], 'rama')
        S.f([V(a, e, g), V(b, e, g), V(b, y, g), V(a, y, g)], 'rama')
        S.skrzynka(a + 0.6, b - 0.6, e - 0.2, e, g - 0.9, g - 0.55, 'lampa', spod='lampa')


def luk_bramy(w, zd, zg, n):
    return [(-w, zd)] + [(-w * math.cos(math.pi * k / n), zg + w * math.sin(math.pi * k / n)) for k in range(n + 1)] + [(w, zd)]


@z_bliska
def portal(S, B, lod, M, glebia=3.5, w=2.05, zg=3.0, z=ZP, wejscie='M_wejscie'):
    """Wejście: biały łuk ze złotą krawędzią, drzwi w ciemnej ramie, lampa nad drzwiami. Początek układu — środek progu, front −Y."""
    S.M = M
    n = 4 if lod else 10
    zew, zl, wew = luk_bramy(w, z, z + zg - 0.5, n), luk_bramy(w - 0.15, z, z + zg - 0.5, n), luk_bramy(w - 0.6, z, z + zg - 0.5, n)
    na = lambda P, y: [V(x, y, q) for x, q in P]
    S.loft([na(zew, 0), na(zew, glebia)], 'lakier', zamk=False)
    S.loft([na(zl, 0), na(zew, 0)], 'zloto', zamk=False, gl=False)
    S.loft([na(wew, 0), na(zl, 0)], 'rama', zamk=False, gl=False)
    y = 0.1 if lod else 0.65
    if not lod:
        S.loft([na(wew, y), na(wew, 0)], 'rama', zamk=False)
    S.grupa()
    S.f([V(x, y, q) for x, q in reversed(wew[1:-1])], 'rama')
    a, g = w - 0.6, z + zg - 0.5
    S.tafla([V(-a, y, z), V(a, y, z), V(a, y, g), V(-a, y, g)], 'drzwi')
    if not lod:
        S.skrzynka(-a * 0.6, a * 0.6, y - 0.22, y, g + 0.25, g + 0.48, 'lampa', spod='lampa')
        if wejscie:
            B.punkt(wejscie, M @ V(0, -0.5, z), M.to_3x3() @ V(0, -1, 0))
    S.M = None


# ------------------------------------------------------------------------------------------------ woda i zieleń
def lustro(S, pts, z, mat='woda-filtra', pasy=((0.0, 0.0), (2.0, 0.6), (4.2, 1.0))):
    """Lustro wody w obrysie wypukłym (CCW): przy brzegu jasne i nocą podświetlone, w głąb ciemniejsze, dalej gładkie szkło.
    `pasy` [(odległość od brzegu, głębia 0–1)]; jeden pas = gładka tafla o tej głębi."""
    S.grupa()
    P = [(pts if d < 1e-9 else odsun(pts, -d, True), g) for d, g in pasy]
    n = len(pts)
    for (A, g), (C, h) in zip(P, P[1:]):
        for i in range(n):
            j = (i + 1) % n
            S.f([V(*A[i], z), V(*A[j], z), V(*C[j], z), V(*C[i], z)], mat + '-brzeg', uv=[(g, 0), (g, 0), (h, 0), (h, 0)])
    S.f([V(*p, z) for p in P[-1][0]], mat, uv=[(P[-1][1], 0)] * n)


def trawnik(S, lod, pts, h=0.22, b=0.32, mat='murawa-1'):
    """Trawnik w białym krawężniku: obrys CCW, także wklęsły (łuki wokół zbiorników)."""
    if lod:
        S.grupa()
        S.f([V(*p, ZP + 0.12) for p in pts], mat)
        return
    wzdluz(S, pts, [(0, ZP), (0, ZP + h), (-b, ZP + h), (-b, ZP + h - 0.08)], 'okladzina-2', maty={3: None}, zamk=True, gl=False)
    S.grupa()
    S.f([V(*p, ZP + h - 0.08) for p in odsun(pts, -b, True)], mat)


def krzew(S, lod, x, y, r=1.0, nr=0, z=None):
    """Krzew z liśćmi na trawniku (`tn_zielen.py`), w układzie `S.M`."""
    p = (S.M or ID) @ V(x, y, ZP + 0.12 if z is None else z)
    tn_zielen.krzew(lod, p.x, p.y, p.z, r, nr)


def piana(S, x, y, z, kier=0.0, dl=4.0, szer=3.4, nr=0):
    """Piana na wodzie: płat o nierównym brzegu i pęcherze niknące w stronę `kier` [°]. Kształt zależy tylko od `nr`."""
    los = lambda k: math.fmod(abs(math.sin((nr * 7.3 + k * 1.7 + 0.5) * 12.9898) * 43758.5453), 1.0)
    S.M = (S.M or ID) @ T(x, y, z) @ Rz(kier)
    S.grupa()
    S.f([V(dl * 0.5 * math.cos(a) * (0.8 + 0.4 * los(k)) + dl * 0.32, szer * 0.5 * math.sin(a) * (0.82 + 0.3 * los(k + 20)), 0) for k, a in enumerate(2 * math.pi * i / 11 for i in range(11))], 'woda-piana')
    for k in range(7):
        u, r = (k + 0.6) / 7, 0.34 - 0.03 * k + 0.12 * los(k + 40)
        cx, cy = dl * (0.95 + 1.25 * u), szer * 0.42 * (2 * los(k + 60) - 1) * (1 - 0.35 * u)
        S.f([V(cx + r * math.cos(i * math.pi / 3), cy + r * math.sin(i * math.pi / 3), 0) for i in range(6)], 'woda-piana')
    S.M = None


# ------------------------------------------------------------------------------------------------ technika
def wentylator(S, B, lod, nr, x, y, z, r=0.86, h=0.5, okres=2.4, M=None):
    """Kosz wentylatora i wirnik z czterech łopatek (`ruch_wentylator_<nr>`)."""
    M = (M or ID) @ T(x, y, z)
    S.M = M
    if lod:
        S.toczona([(r, 0), (r, h), (0, h)], 6, 'metal', maty=['metal', 'rama'])
        S.M = None
        return
    S.toczona([(r, 0), (r, h), (r * 0.82, h), (r * 0.82, 0.06)], 12, 'metal')
    S.pierscien(0, r * 0.82, 0.06, 12, 'rama')
    S.M = None
    W = Ksztalt()
    a, b = r * 0.07, r * 0.77
    for k in range(4):
        W.M = M @ Rz(k * 90)
        W.grupa()
        W.f([V(a, -r * 0.24, h * 0.42), V(b, -r * 0.28, h * 0.34), V(b, r * 0.19, h * 0.74), V(a, r * 0.12, h * 0.70)], 'metal')
    n = 'ruch_wentylator_%d' % nr
    B.dodaj(0, n, W)
    B.ruch(n, 'obrot', M @ V(0, 0, 0), M.to_3x3() @ V(0, 0, 1), okres=okres, cien=False, opis='Wentylator na dachu.')


@z_bliska
def rurociag(S, lod, pts, r, n=8, kolana=None, kolnierze=True, mat='metal', obejmy=()):
    """Rura z kolanami i kołnierzami na końcach; `obejmy` — ułamki długości najdłuższych odcinków ze złotą obejmą."""
    P = trasa(pts, kolana or r * 2.2, 1 if lod else 2)
    S.rura(P, r, n=5 if lod else n, mat=mat)
    if lod:
        return
    W = [Vector(p) for p in pts]
    if kolnierze:
        for p, q in ((W[0], W[1]), (W[-1], W[-2])):
            t = (q - p).normalized()
            S.os(p, p + t * 0.35, r * 1.28, r * 1.28, n, 'rama', kap0='rama', kap1='rama')
    for i, u in obejmy:
        p, q = W[i], W[i + 1]
        t = (q - p).normalized()
        c = p.lerp(q, u)
        S.os(c - t * 0.14, c + t * 0.14, r * 1.12, r * 1.12, n, 'zloto', kap0='zloto', kap1='zloto')


def kanal(S, lod, p0, p1, w=1.5, h=0.45, pole=1.55):
    """Kanał energii w posadzce: ciemna rynna, świecące tafle, złote łączniki."""
    p0, p1 = Vector((*p0, 0)), Vector((*p1, 0))
    L = (p1 - p0).length
    S.M = T(p0.x, p0.y) @ Matrix.Rotation(math.atan2((p1 - p0).y, (p1 - p0).x), 4, 'Z')
    S.skrzynka(0, L, -w / 2, w / 2, ZP, ZP + h, 'rama', f=0.0 if lod else 0.12)
    k = 1 if lod else max(1, round(L / pole))
    d = L / k
    a = w * 0.28
    for i in range(k):
        x0, x1 = i * d + 0.1, (i + 1) * d - 0.12
        S.tafla([V(x0, a, ZP + h + 0.11), V(x0, -a, ZP + h + 0.11), V(x1, -a, ZP + h + 0.11), V(x1, a, ZP + h + 0.11)], 'szklo-hali')
        if not lod and i:
            S.skrzynka(i * d - 0.12, i * d + 0.12, -w * 0.41, w * 0.41, ZP + h - 0.05, ZP + h + 0.23, 'zloto')
    S.M = None


@z_bliska
def izolator(S, x, y, z, h=1.5, r=0.2):
    S.M = T(x, y, z)
    S.toczona([(r * 1.7, h * 0.05), (r * 0.8, h * 0.4), (r * 1.6, h * 0.5), (r * 0.7, h * 0.86), (r * 0.9, h)], 5, 'okladzina-3', gl=False)
    S.M = None


def transformator(S, lod, x, y, kat=0, s=1.0):
    """Transformator na ciemnej płycie: korpus z żebrami chłodnic, trzy izolatory. Zwraca szczyty izolatorów."""
    M = T(x, y) @ Rz(kat)
    S.M = M
    S.skrzynka(-2.5 * s, 2.5 * s, -1.9 * s, 1.9 * s, ZP - 0.1, ZP + 0.3, 'rama', f=0.0 if lod else 0.1)
    S.skrzynka(-1.7 * s, 1.7 * s, -0.95 * s, 0.95 * s, ZP + 0.3, ZP + 2.7 * s, 'metal', gora='rama', f=0.0 if lod else 0.12)
    if not lod:
        for k in range(6):
            u = (-1.45 + k * 0.58) * s
            S.skrzynka(u - 0.12 * s, u + 0.12 * s, -1.55 * s, -0.95 * s, ZP + 0.55, ZP + 2.35 * s, 'okladzina-2', boki=dict(N=None))
            S.skrzynka(u - 0.12 * s, u + 0.12 * s, 0.95 * s, 1.55 * s, ZP + 0.55, ZP + 2.35 * s, 'okladzina-2', boki=dict(S=None))
        S.skrzynka(-1.74 * s, 1.74 * s, -0.99 * s, 0.99 * s, ZP + 2.42 * s, ZP + 2.54 * s, 'zloto')
    S.M = None
    top = []
    for k in (-1, 0, 1):
        q = M @ V(k * 1.05 * s, 0, ZP + 2.7 * s)
        if not lod:
            izolator(S, q.x, q.y, q.z, 1.4 * s)
        top.append(q + V(0, 0, 1.4 * s))
    return top


@z_bliska
def zbiornik(S, lod, x, y, r, z1, z0=ZP, n=16, pas=0.6, mat='lakier'):
    """Zbiornik stojący o miękkim dachu ze złotym pasem i ciemnym cokołem."""
    n = 10 if lod else n
    S.M = T(x, y)
    if lod:
        S.toczona([(r, z0), (r, z1 - r * 0.35), (r * 0.6, z1 - r * 0.05), (0, z1)], n, mat)
    else:
        S.toczona([(r + 0.12, z0), (r + 0.12, z0 + 0.5)], n, 'rama')
        S.toczona([(r, z0 + 0.5), (r, z1 - r * 0.42), (r * 0.84, z1 - r * 0.13), (r * 0.3, z1), (0, z1)], n, mat, maty=[mat] * 3 + ['rama'])
        zp = z0 + (z1 - z0) * pas
        S.toczona([(r + 0.06, zp), (r + 0.06, zp + 0.2)], n, 'zloto')
    S.M = None
