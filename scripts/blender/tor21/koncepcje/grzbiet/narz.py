# ŻYWY GRZBIET — narzędzia bryłowe: przekroje ciągnięte wzdłuż toru, żebra i łuki, rury, okna, korony drzew, szkło.
# Metry, układ przęsła z kontraktu (+X lot, +Y kosmos, +Z góra). Wszystko trafia do bufora warsztatu (`w.czesc` go zamyka),
# a tafle szkła do osobnego bufora: w grze szkło to osobny rysunek (src/3d/szklo), tu osobny materiał.
import math
import random
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
import baza
import warsztat as w

M = baza.M
pi, sin, cos = math.pi, math.sin, math.cos

# ── Barwy (liniowe) i kody powierzchni ──
porcelana, kosc, satyna, mosiadz = w.porcelain, w.bone, w.champagne, w.brass
stal, tytan, grafit, guma, blacha = w.steel, w.titan, w.graphite, w.void, w.vent
szyby, cieple, listwa, oprawa, cyjan, zolty, godlo = w.glazing, w.soft, w.strip, w.polar, w.aqua, w.signal, w.enamel
perla = w.nowy_kolor('Grzbiet • perła', (.60, .60, .575))                     # chłodniejsza, jaśniejsza powłoka od słońca
lupek = w.nowy_kolor('Grzbiet • łupek', (.105, .125, .142), .06)              # chodniki i pokłady
miedz = w.nowy_kolor('Grzbiet • uzwojenie', (.40, .185, .075), .17)
woda = w.nowy_kolor('Grzbiet • woda', (.012, .10, .13))
ziemia = w.nowy_kolor('Grzbiet • ziemia', (.055, .060, .030))
trawa = w.nowy_kolor('Grzbiet • trawa', (.14, .29, .070))
LISCIE = ((.055, .175, .050), (.095, .255, .062), (.150, .340, .078), (.225, .400, .085))
KWIATY = ((.62, .28, .33), (.58, .20, .05), (.66, .47, .09))
# okna: wnętrza ciepłe, przygaszone, chłodne i ciemne
OKNA = [w.nowy_kolor(f'Grzbiet • okno {i}', c, k) for i, (c, k) in enumerate(
    (((1.0, .56, .22), .61), ((.72, .36, .125), .61), ((.42, .19, .06), .61), ((.95, .74, .46), .61), ((.36, .46, .56), .61)))]
ciemne = w.nowy_kolor('Grzbiet • szyba ciemna', (.020, .036, .045))
polmrok = w.nowy_kolor('Grzbiet • listwa przygaszona', (.42, .205, .062), .81)
czerwone = w.nowy_kolor('Grzbiet • tylne światła', (1.0, .045, .015), .81)
bursztyn = w.nowy_kolor('Grzbiet • bursztyn', (1.0, .36, .035), .81)
cyjan_cichy = w.nowy_kolor('Grzbiet • cyjan spoczynkowy', (.010, .115, .145), 1.0)
# fala cewek: od bieli plazmy przy platformie do głębokiego błękitu na skraju
FALA = [w.nowy_kolor(f'Grzbiet • fala {i}', c, 1.0) for i, c in enumerate(
    ((.20, .74, .95), (.085, .55, .84), (.040, .37, .66), (.020, .235, .47), (.011, .140, .31), (.006, .075, .185), (.004, .040, .105)))]


def trojkaty(): return sum(len(f) - 2 for f in w.F) + len(ZF) + sum(len(f) - 2 for f in SZF)


def dodaj(v, f, m):
    """Wierzchołki, ściany i materiał (jeden albo lista na ściany)."""
    i = len(w.V); w.V.extend(tuple(p) for p in v); w.F.extend(tuple(i + k for k in q) for q in f)
    w.M.extend(m if isinstance(m, list) else [m] * len(f))


class zmien:
    """Wszystko, co dodano w bloku `with`, przepuszczone przez funkcję (x, y, z) → (x, y, z)."""
    def __init__(self, f, odwroc=False): self.f, self.odwroc = f, odwroc
    def __enter__(self): self.a, self.b, self.s, self.z = len(w.V), len(w.F), len(SZV), len(ZV)
    def __exit__(self, *_):
        ZV[self.z:] = [tuple(self.f(*p)) for p in ZV[self.z:]]
        w.V[self.a:] = [tuple(self.f(*p)) for p in w.V[self.a:]]; SZV[self.s:] = [tuple(self.f(*p)) for p in SZV[self.s:]]
        if self.odwroc: w.F[self.b:] = [tuple(reversed(q)) for q in w.F[self.b:]]


def lustro_y(): return zmien(lambda x, y, z: (x, -y, z), True)


# ── Szkło: osobny bufor ──
SZV, SZF = [], []
def tafla(*p):
    i = len(SZV); SZV.extend(tuple(q) for q in p); SZF.append(tuple(range(i, i + len(p))))


def szklo_mat():
    m, g = M.material('Grzbiet · szkło')
    if g is None: return m
    lw = g.wezel('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .30
    fac = M.W(g, lw.outputs['Facing'], 'f')
    alfa = g.clamp(fac * fac * .55 + .17, .15, .82)
    return M.zakoncz(m, g, (.030, .085, .100), (.030, .066, .078), szorst=.05, odbicie=1.0, przezr=1 - alfa)


# ── Zieleń: osobny bufor, wspólne wierzchołki i gładkie normalne; barwa w wierzchołkach (dół korony ciemny, czubek jasny) ──
ZV, ZF, ZB = [], [], []
def lisc(v, f, b):
    i = len(ZV); ZV.extend(tuple(p) for p in v); ZF.extend(tuple(i + k for k in q) for q in f); ZB.extend(b)


def scal(nazwa, **pola):
    """Zamyka wszystkie trzy bufory w jednym obiekcie: bryły (płasko cieniowane), zieleń (gładko) i szkło (drugi materiał)."""
    import numpy as np
    barwy = {k: (*w.pal[k].diffuse_color[:3], w.KODY.get(k, 0.0)) for k in set(w.M)}; v, t, c = [], [], []
    for f, m in zip(w.F, w.M): o = len(v); v += [w.V[i] for i in f]; c += [barwy[m]] * len(f); t += [(o, o + i, o + i + 1) for i in range(1, len(f) - 1)]
    nb = len(t); o = len(v); v += ZV; c += [(*q, 0.0) for q in ZB]; t += [(o + a, o + b, o + d) for a, b, d in ZF]; nz = len(t)
    for f in SZF: o = len(v); v += [SZV[i] for i in f]; c += [(.037, .174, .189, .47)] * len(f); t += [(o, o + i, o + i + 1) for i in range(1, len(f) - 1)]
    me = baza.siatka(nazwa, np.array(v), np.array(t).ravel(), [('Color', 'FLOAT_COLOR', np.array(c))], baza.material_kodow())
    n = np.arange(len(t)); me.polygons.foreach_set('use_smooth', (n >= nb) & (n < nz))
    if len(t) > nz: me.materials.append(szklo_mat()); me.polygons.foreach_set('material_index', (n >= nz).astype(np.int32))
    for q in (w.V, w.F, w.M, SZV, SZF, ZV, ZF, ZB): q.clear()
    ob = baza.bpy.data.objects.new(nazwa, me)
    for k, q in pola.items(): ob[k] = q
    print(f'  {nazwa}: bryły {nb}, zieleń {nz - nb}, szkło {len(t) - nz}, razem {len(t)}', flush=True)
    return ob


def odcien(x, y, los, kwiaty=.03):
    """Barwa korony: płaty odcieni zmieniają się łagodnie w terenie, a sąsiednie drzewa różnią się tylko trochę."""
    if los.random() < kwiaty: c = los.choice(KWIATY)
    else:
        t = .5 + .28 * sin(x * .0151 + 1.7 * sin(y * .011)) + .22 * sin(y * .023 - x * .0063); a, b = LISCIE[int(t * 2.99)], LISCIE[int(t * 2.99) + 1]; q = t * 2.99 % 1
        c = tuple(a[i] * (1 - q) + b[i] * q for i in range(3))
    j = los.uniform(.78, 1.24); return tuple(q * j for q in c)


# ── Bryły ──
def _ccw(p):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) > 0


def _wieko(n, p, od, naprzod):
    """Zaślepka wielokąta p (2D), także wklęsłego; numery od `od`."""
    wypukly = all((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > -1e-6 for a, b, c in zip(p, p[1:] + p[:1], p[2:] + p[:2]))
    if wypukly: f = [tuple(range(n))]
    else:
        f = []
        for t in tessellate_polygon([[Vector((q[0], q[1], 0)) for q in p]]):
            a, b, c = (p[k] for k in t); s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            f.append(tuple(t) if s > 0 else tuple(reversed(t)))
    return [tuple(od + k for k in (q if naprzod else reversed(q))) for q in f]


def ciag(profil, x0, x1, m, konce=True, bez=()):
    """Przekrój (y, z) wyciągnięty wzdłuż X. `m` — materiał albo lista na krawędzie i → i+1; `bez` — numery pominiętych krawędzi."""
    p = list(profil); mm = list(m) if isinstance(m, (list, tuple)) else [m] * len(p); n = len(p); bez = set(bez)
    if not _ccw(p):
        p = p[::-1]; mm = [mm[(n - 2 - i) % n] for i in range(n)]; bez = {(n - 2 - i) % n for i in bez}
    v = [(x, y, z) for x in (x0, x1) for y, z in p]; f, k = [], []
    for i in range(n):
        if i in bez: continue
        j = (i + 1) % n; f.append((i, j, j + n, i + n)); k.append(mm[i])
    if konce:
        for q in _wieko(n, p, n, True) + _wieko(n, p, 0, False): f.append(q); k.append(mm[0])
    dodaj(v, f, k)


def pudlo(x0, x1, y0, y1, z0, z1, m, bez=''):
    """Prostopadłościan od–do. `bez`: litery pominiętych ścian: d dół, g góra, p przód (+X), t tył (−X), k kosmos (+Y), o od planety (−Y)."""
    v = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    s = dict(d=(3, 2, 1, 0), g=(4, 5, 6, 7), o=(0, 1, 5, 4), p=(1, 2, 6, 5), k=(2, 3, 7, 6), t=(3, 0, 4, 7))
    dodaj(v, [q for n, q in s.items() if n not in bez], m)


def kwad(a, b, c, d, m): dodaj((a, b, c, d), [(0, 1, 2, 3)], m)


def loft(pierscienie, m, konce=True, zamkniety=False):
    """Pierścienie punktów 3D (ta sama liczba, przeciwnie do zegara patrząc od końca ku początkowi) połączone ścianami."""
    n = len(pierscienie[0]); v = [p for r in pierscienie for p in r]; f, k = [], []; mm = m if isinstance(m, (list, tuple)) else [m] * n
    ile = len(pierscienie)
    for j in range(ile if zamkniety else ile - 1):
        a, b = j * n, ((j + 1) % ile) * n
        for i in range(n): q = (i + 1) % n; f.append((a + i, a + q, b + q, b + i)); k.append(mm[i])
    if konce and not zamkniety: f += [tuple(range(n - 1, -1, -1)), tuple(range(len(v) - n, len(v)))]; k += [mm[0], mm[0]]
    dodaj(v, f, k)


def wreg(punkty, x, szer, gr, m, bez_spodu=False, konce=False):
    """Żebro w płaszczyźnie poprzecznej: łamana (y, z), szerokość wzdłuż X, grubość na zewnątrz łuku (na lewo od biegu)."""
    v, f = [], []; n = len(punkty)
    for i, (y, z) in enumerate(punkty):
        a, b = punkty[max(0, i - 1)], punkty[min(n - 1, i + 1)]; dy, dz = b[0] - a[0], b[1] - a[1]; l = math.hypot(dy, dz) or 1
        g = gr(i / (n - 1)) if callable(gr) else gr; s = szer(i / (n - 1)) if callable(szer) else szer
        ny, nz = -dz / l * g, dy / l * g
        v += [(x - s / 2, y, z), (x + s / 2, y, z), (x + s / 2, y + ny, z + nz), (x - s / 2, y + ny, z + nz)]
    for i in range(n - 1):
        a, b = 4 * i, 4 * i + 4
        f += [(a + 1, a + 2, b + 2, b + 1), (a + 2, a + 3, b + 3, b + 2), (a + 3, a, b, b + 3)]
        if not bez_spodu: f.append((a, a + 1, b + 1, b))
    if konce: f += [(3, 2, 1, 0), (4 * n - 4, 4 * n - 3, 4 * n - 2, 4 * n - 1)]
    dodaj(v, f, m)


def rura(punkty, r, m, n=6, konce=False, faza=.5):
    """Rura po łamanej z uciosami w kolanach."""
    p = [Vector(q) for q in punkty]; v, f = [], []; u0 = None
    for i, q in enumerate(p):
        t1 = (q - p[i - 1]).normalized() if i else None; t2 = (p[i + 1] - q).normalized() if i + 1 < len(p) else None
        t = (t1 + t2).normalized() if t1 and t2 else (t1 or t2)
        if u0 is None: u0 = t.cross(Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((0, 1, 0))).normalized()
        u = (u0 - t * u0.dot(t)).normalized(); s = t.cross(u); u0 = u
        k = 1 / max(.5, t.dot(t1)) if t1 and t2 else 1
        rr = (r[i] if isinstance(r, (list, tuple)) else r) * (1 + (k - 1) * .5)
        v += [q + (u * cos((j + faza) * 2 * pi / n) + s * sin((j + faza) * 2 * pi / n)) * rr for j in range(n)]
    for i in range(len(p) - 1):
        for j in range(n): q = (j + 1) % n; f.append((i * n + j, i * n + q, (i + 1) * n + q, (i + 1) * n + j))
    if konce: f += [tuple(range(n - 1, -1, -1)), tuple(range(len(v) - n, len(v)))]
    dodaj(v, f, m)


def walec(x, y, z0, z1, r0, m, n=12, r1=None, sy=1.0, gora=None, bez_gory=False):
    r1 = r0 if r1 is None else r1
    v = [(x + r * cos((i + .5) * 2 * pi / n), y + r * sy * sin((i + .5) * 2 * pi / n), z) for z, r in ((z0, r0), (z1, r1)) for i in range(n)]
    f = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]; k = [m] * n
    if not bez_gory: f.append(tuple(range(n, 2 * n))); k.append(gora or m)
    dodaj(v, f, k)


def obrotowa(x, y, warstwy, n=16, sx=1.0, sy=1.0, wieko=True, od=0.0, do=2 * pi):
    """Bryła obrotowa: warstwy (z, promień, materiał pasa do następnej warstwy)."""
    pelna = abs(do - od - 2 * pi) < 1e-6; ile = n if pelna else n + 1
    kat = [od + (do - od) * i / n for i in range(ile)]
    v = [(x + r * sx * cos(a), y + r * sy * sin(a), z) for z, r, _ in warstwy for a in kat]; f, k = [], []
    for j in range(len(warstwy) - 1):
        if warstwy[j][2] is None: continue
        for i in range(n):
            q = (i + 1) % ile; f.append((j * ile + i, j * ile + q, (j + 1) * ile + q, (j + 1) * ile + i)); k.append(warstwy[j][2])
    if wieko and warstwy[-1][1] > .5: f.append(tuple(range((len(warstwy) - 1) * ile, len(warstwy) * ile))); k.append(warstwy[-1][2] or warstwy[-2][2])
    dodaj(v, f, k)


def plaska(punkty, z, m, dol=False):
    """Wielokąt poziomy (x, y) na wysokości z."""
    p = list(punkty)
    if not _ccw(p): p.reverse()
    dodaj([(x, y, z) for x, y in p], _wieko(len(p), p, 0, not dol), m)


def bryla(plan, z0, z1, boki, gora=None, dol=None):
    """Graniastosłup pionowy z planu (x, y)."""
    p = list(plan)
    if not _ccw(p): p.reverse()
    n = len(p); v = [(x, y, z) for z in (z0, z1) for x, y in p]
    f = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]; k = [boki] * n
    if gora is not None: q = _wieko(n, p, n, True); f += q; k += [gora] * len(q)
    if dol is not None: q = _wieko(n, p, 0, False); f += q; k += [dol] * len(q)
    dodaj(v, f, k)


# ── Życie: okna, zieleń, ludzie ──
def okna(a, b, z0, z1, los, krok=11.0, rzad=8.75, wys=4.4, szer=.62, udzial=.4, na_zewn=.7, waga=(7, 2, 1, 3, 1), grupy=True):
    """Rzędy świecących lokali na ścianie pionowej od a do b (x, y); normalna na prawo od biegu a → b."""
    dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy)
    if L < krok: return
    ux, uy = dx / L, dy / L; nx, ny = uy * na_zewn, -ux * na_zewn; n = int(L / krok); od = (L - n * krok) / 2
    v, f, k = [], [], []
    for r in range(int((z1 - z0) / rzad)):
        z = z0 + r * rzad + (rzad - wys) * .5; i = 0
        while i < n:
            dl = los.choice((1, 1, 2, 3)) if grupy else 1; dl = min(dl, n - i)
            if los.random() < udzial:
                p, q = od + i * krok + krok * (1 - szer) / 2, od + (i + dl) * krok - krok * (1 - szer) / 2
                o = len(v)
                for s, h in ((p, z), (q, z), (q, z + wys), (p, z + wys)): v.append((a[0] + ux * s + nx, a[1] + uy * s + ny, h))
                f.append((o, o + 1, o + 2, o + 3)); k.append(los.choices(OKNA, waga)[0])
            i += dl
    dodaj(v, f, k)


def drzewo(x, y, z, r, h, m=None, n=5, obrot=0.0, los=random.Random(7)):
    """Korona z dwóch pierścieni (n = 5: 20 trójkątów); pnia z tej odległości nie widać."""
    c = m if isinstance(m, tuple) else odcien(x, y, los, .05); v, b = [(x, y, z)], [tuple(q * .30 for q in c)]
    for k, s, d, j in ((.40, 1.0, 0, .62), (.74, .74, .5, 1.0)):
        v += [(x + r * s * cos(obrot + (i + d) * 2 * pi / n), y + r * s * sin(obrot + (i + d) * 2 * pi / n), z + h * k) for i in range(n)]; b += [tuple(q * j for q in c)] * n
    v.append((x + r * .1, y - r * .08, z + h)); b.append(tuple(q * 1.18 for q in c)); f = []
    for i in range(n):
        j = (i + 1) % n; f += [(0, 1 + j, 1 + i), (1 + i, 1 + j, 1 + n + i), (1 + j, 1 + n + j, 1 + n + i), (1 + n + i, 1 + n + j, 1 + 2 * n)]
    lisc(v, f, b)


def gaj(x0, x1, y0, y1, z, los, krok=16.0, wys=(9, 20), dno=lambda x, y: 0.0, maska=None, kwiaty=.03, brzeg=2.0, pelne=False):
    """Zwarte korony: na każdą komórkę jedna, między nimi ciemne zagłębienia. 4 trójkąty na koronę, `pelne` — 12 (kopulaste)."""
    nx, ny = max(1, round((x1 - x0) / krok)), max(1, round((y1 - y0) / krok)); dx, dy = (x1 - x0) / nx, (y1 - y0) / ny; v, f, b, nr = [], [], [], {}
    def wierz(i, j):
        if (i, j) not in nr:
            sk = i in (0, nx) or j in (0, ny); x, y = x0 + dx * i, y0 + dy * j
            if not sk: x += los.uniform(-.24, .24) * dx; y += los.uniform(-.24, .24) * dy
            nr[i, j] = len(v); v.append((x, y, z + dno(x, y) + (brzeg if sk else wys[0] * los.uniform(.3, .6)))); b.append(tuple(q * .34 for q in LISCIE[1]))
        return nr[i, j]
    for i in range(nx):
        for j in range(ny):
            cx, cy = x0 + dx * (i + .5), y0 + dy * (j + .5)
            if maska and not maska(cx, cy): continue
            c = odcien(cx, cy, los, kwiaty); q = [wierz(i, j), wierz(i + 1, j), wierz(i + 1, j + 1), wierz(i, j + 1)]
            cx += los.uniform(-.16, .16) * dx; cy += los.uniform(-.16, .16) * dy; h = los.uniform(*wys); s = len(v); d = z + dno(cx, cy)
            if pelne:
                for a in range(4):
                    px, py, pz = v[q[a]]; v.append((cx + (px - cx) * .66, cy + (py - cy) * .66, pz + (d + h - pz) * .66)); b.append(c)
                v.append((cx, cy, d + h)); b.append(tuple(t * 1.2 for t in c))
                for a in range(4): e = (a + 1) % 4; f += [(q[a], q[e], s + e), (q[a], s + e, s + a), (s + a, s + e, s + 4)]
            else:
                v.append((cx, cy, d + h)); b.append(tuple(t * 1.12 for t in c)); f += [(q[a], q[(a + 1) % 4], s) for a in range(4)]
    lisc(v, f, b)


def zywoplot(p, q, z, los, n=4, szer=26.0, wys=(16, 34)):
    """Zieleń wzdłuż krawędzi balkonu od p do q: `n` koron po 4 trójkąty."""
    dx, dy = (q[0] - p[0]) / n, (q[1] - p[1]) / n; l = math.hypot(dx, dy) or 1; nx, ny = -dy / l * szer, dx / l * szer
    for i in range(n):
        a = (p[0] + dx * i, p[1] + dy * i); c = odcien(a[0], a[1] + z * 2, los, .08); d = tuple(t * .4 for t in c)
        lisc([(*a, z + 3), (a[0] + dx, a[1] + dy, z + 3), (a[0] + dx + nx, a[1] + dy + ny, z + 3), (a[0] + nx, a[1] + ny, z + 3), (a[0] + dx * .5 + nx * .5, a[1] + dy * .5 + ny * .5, z + los.uniform(*wys))],
             [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], [d, d, d, d, tuple(t * 1.15 for t in c)])


def szpaler(x0, x1, y, z, los, krok=26.0, r=(8, 12), h=(16, 26), udzial=1.0, kwiaty=.06, n=5):
    x = x0 + krok / 2
    while x < x1:
        if los.random() < udzial: drzewo(x + los.uniform(-3, 3), y + los.uniform(-2, 2), z, los.uniform(*r), los.uniform(*h), odcien(x, y, los, kwiaty), n, los.random() * 6)
        x += krok


def ostroluk(cy, z, r, h, n=10, od=0.0, do=1.0, wykl=1.25):
    """Łuk sklepienia od strony planety do kosmosu: punkty (y, z)."""
    p = []
    for i in range(n + 1):
        a = pi * (1 - (od + (do - od) * i / n)); p.append((cy + r * cos(a) * (1 if abs(cos(a)) < 1e-9 else abs(cos(a)) ** (wykl - 1)), z + h * sin(a)))
    return p
