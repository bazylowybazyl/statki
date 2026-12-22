# CIĄGI EKRANÓW wbudowane w ring Terra Novy: gzyms kanału, okno między pylonami, korona nawisu i elewacje pałaców Arkadii.
#   blender -b --factory-startup --threads 2 --python-exit-code 1 --python scripts/blender/propaganda/ciagi.py -- assets/propaganda/ciagi.glb [Gzyms,Okno,…]
# Metry, układ lokalny modułów ringu (r01-orbita.py): początek na osi kanału, przód ku +Y. `Rama-<rodzaj>-<0|1|2>` — obudowa w trzech
# poziomach, `Lico-<rodzaj>` — sama powierzchnia obrazu. UV lica: (metry w stronę czytania, 0…1 w górę); UV ramy: (łuna obrazu, metry).
# Wymiary brył, na których ekrany leżą, pochodzą z r01-orbita.py (`widelec`), nawierzchnia21.js (okap nawisu) i r01-arkadia.py.
import sys, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import warsztat_prop as W
from warsztat_prop import *
from math import sin, cos, pi

POL = 473.0                      # pół modułu pylonu (krok 946 m)
lico = []                        # [(cztery rogi (x, y, z)), (cztery uv)] bieżącego modułu


def pas_x(x0, x1, prof, m):
    """Profil [(y, z)] wyciągnięty wzdłuż X, końce zamknięte."""
    n = len(prof); v = [(x, y, z) for x in (x0, x1) for y, z in prof]
    pole = sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(prof, prof[1:] + prof[:1]))
    f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if pole < 0: f = [tuple(reversed(q)) for q in f]
    emit(v, f, m)


def szyba(rogi, uv): lico.append((rogi, uv))


def zloz(nazwa, probki):
    """Bufor warsztatu → rama z okluzją i łuną: ile światła obrazu dochodzi do wierzchołka (suma po próbkach lica)."""
    o = model(nazwa, 90, 34); s = o.data; norm = [Vector() for _ in s.vertices]
    for p in s.polygons:
        for i in p.vertices: norm[i] += p.normal * p.area
    lu = []
    for v, n in zip(s.vertices, norm):
        n = n.normalized() if n.length else Vector((0, 1, 0)); e = 0
        for p, ns, pole in probki:
            d = p - v.co; q = d.length_squared + pole * .12; a = n.dot(d); b = -ns.dot(d)
            if a > 0 and b > 0: e += a * b * pole / (q * q * pi)
        lu.append((min(1.6, e * 1.5), -v.co.x))
    u = s.uv_layers.new(name='UVMap')
    for l in s.loops: a, b = lu[l.vertex_index]; u.data[l.index].uv = (a, 1 - b)
    return o


def zloz_lico(nazwa, gesto=24):
    """Lico → siatka z UV i próbki powierzchni do łuny."""
    v, f, uvy, probki = [], [], [], []; mapa = {}
    for rogi, uv in lico:
        ix = []
        for r, t in zip(rogi, uv):
            k = (round(r[0], 2), round(r[1], 2), round(r[2], 2))
            if k not in mapa: mapa[k] = len(v); v.append(r); uvy.append(t)
            ix.append(mapa[k])
        f.append(ix); p = [Vector(r) for r in rogi]; a, b = p[1] - p[0], p[3] - p[0]; n = a.cross(p[2] - p[0]).normalized()
        nx, nz = max(1, round(a.length / gesto)), max(1, round(b.length / gesto)); pole = a.cross(p[2] - p[0]).length / (nx * nz)
        for i in range(nx):
            for j in range(nz):
                s, t = (i + .5) / nx, (j + .5) / nz; probki.append(((p[0].lerp(p[1], s)).lerp(p[3].lerp(p[2], s), t), n, pole))
    s = bpy.data.meshes.new(nazwa); s.from_pydata(v, [], f); s.update(); u = s.uv_layers.new(name='UVMap')
    for l in s.loops: a, b = uvy[l.vertex_index]; u.data[l.index].uv = (a, 1 - b)
    s.shade_smooth(); o = bpy.data.objects.new(nazwa, s); bpy.context.scene.collection.objects.link(o); lico.clear()
    print(f'{nazwa}: {len(f)} ścian', flush=True); return o, probki


# ---------------------------------------------------------------- GZYMS: belkowanie na głowicach pylonów, tuż pod krawędzią pokładu
# Szkło pochylone 14° ku górze (kamera gry patrzy z góry). Głowica pylonu ma czoło na y = −1313, ramiona na −1244, lampa jonowa na −1201.
class Skos:
    """Układ (a — w górę po szkle, b — od szkła ku widzowi) na płaszczyźnie YZ."""
    def __init__(self, y, z, stopnie, wys): t = math.radians(stopnie); self.o = (y, z); self.t = (-sin(t), cos(t)); self.n = (cos(t), sin(t)); self.wys = wys
    def __call__(self, a, b): return (self.o[0] + self.t[0] * a + self.n[0] * b, self.o[1] + self.t[1] * a + self.n[1] * b)
    def prof(self, *ab): return [self(a, b) for a, b in ab]


def skos_szyba(S, odcinki, H):
    for x0, x1 in odcinki:
        d, g = S(0, 0), S(H, 0)
        szyba([(x1, *d), (x0, *d), (x0, *g), (x1, *g)], [(-x1, 0), (-x0, 0), (-x0, 1), (-x1, 1)])


GZ = Skos(-1204, -846, 14, 148)
GZ_ODC = ((-POL, -80), (80, POL))


ZL_ODC = ((-POL / 2, POL / 2),)      # łącznik na końcach portu R01: rytm głowic przesuwa się tam o pół modułu, lampy nie ma


def gzyms(L, odc=GZ_ODC, lampa=True):
    S, H = GZ, GZ.wys
    for a, b in odc:
        s = 1 if a > 0 else -1
        if L == 2:
            pas_x(a, b, S.prof((-24, -40), (-24, 9), (-2, 9), (-2, -40)), porcelain); pas_x(a, b, S.prof((H + 2, -40), (H + 2, 11), (H + 26, 8), (H + 26, -40)), porcelain)
            pas_x(a, b, S.prof((-2, -40), (-2, -3), (H + 2, -3), (H + 2, -40)), graphite); continue
        pas_x(a, b, S.prof((-2, -46), (-2, -4), (H + 2, -4), (H + 2, -46)), graphite)                       # skrzynia
        pas_x(a, b, S.prof((-28, -46), (-28, 3), (-21, 12), (-7, 12), (-2, 7), (-2, -46)), porcelain)          # parapet
        pas_x(a, b, S.prof((H + 2, -46), (H + 2, 7), (H + 8, 15), (H + 21, 15), (H + 28, 7), (H + 28, -46)), porcelain)
        if L == 1: continue
        pas_x(a, b, S.prof((-2.2, -4), (-2.2, 2.4), (.6, 1.2), (.6, -4)), graphite); pas_x(a, b, S.prof((H - .6, -4), (H - .6, 1.2), (H + 2.2, 2.4), (H + 2.2, -4)), graphite)
        pas_x(a, b, S.prof((-15.4, 11.6), (-15.4, 13.4), (-12.2, 13.4), (-12.2, 11.6)), brass); pas_x(a, b, S.prof((H + 13, 14.6), (H + 13, 16.6), (H + 16.4, 16.6), (H + 16.4, 14.6)), brass)
        pas_x(a, b, S.prof((-29.4, -30), (-29.4, -22), (-27.8, -22), (-27.8, -30)), strip)                     # światło pod parapetem na ramiona pylonu
        pas_x(a, b, S.prof((H + 28, -30), (H + 28, -8), (H + 30, -8), (H + 30, -30)), vent)
        # pomost obsługi pod szkłem: ruszt, poręcz, wsporniki
        pas_x(a, b, S.prof((-24.6, 11), (-24.6, 27), (-23, 27), (-23, 11)), titan)
        for h in (-14, -18.4): line([(a, *S(h, 26)), (b, *S(h, 26))], .8, brass)
        n = 28
        for i in range(n):
            x = a + (b - a) * (i + .5) / n; beam((x, *S(-23, 26)), (x, *S(-13.6, 26)), .8, titan)
            if i % 2: beam((x, *S(-24, 25)), (x, *S(-27, 4)), 2.2, champagne)
        for i in range(7):
            x = a + (b - a) * (i + .5) / 7
            pas_x(x - 26, x + 26, S.prof((H + 28, -40), (H + 28, -10), (H + 37, -14), (H + 37, -38)), champagne)      # przetwornice na gzymsie
            pas_x(x - 22, x + 22, S.prof((H + 31, -11.6), (H + 31, -10.4), (H + 34.6, -12), (H + 34.6, -13.2)), vent)
            beam((x, *S(40, -44)), (x, -1318, -760), 13, titan, 9); beam((x, *S(118, -44)), (x, -1318, -735), 11, champagne, 8)
            if i % 3 == 1: block(x + 30, *S(H + 28, -26)[:1], S(H + 28, -26)[1], 9, 9, 11, graphite, 2)
        if not lampa: continue
        # pilaster przy lampie jonowej: ceramiczny bok, mosiężna krawędź, światło ku wnęce
        x0, x1 = (56, 80) if s > 0 else (-80, -56)
        pas_x(x0, x1, S.prof((-36, -46), (-36, 14), (-30, 20), (H + 30, 22), (H + 38, 14), (H + 38, -46)), champagne)
        xm = 68 * s; pas_x(xm - 2, xm + 2, S.prof((-26, 19), (-26, 22.6), (H + 26, 24.4), (H + 26, 20.8)), brass)
        xw = 55 * s; pas_x(min(xw, xw - s), max(xw, xw - s), S.prof((-20, 2), (-20, 9), (H + 20, 11), (H + 20, 4)), strip)
        xk = 80.6 * s; pas_x(min(xk, xk + s), max(xk, xk + s), S.prof((2, 3), (2, 5), (H - 2, 5), (H - 2, 3)), soft)
    if L == 1 and lampa:
        for s in (-1, 1): pas_x(*sorted((56 * s, 80 * s)), S.prof((-36, -46), (-36, 18), (H + 38, 18), (H + 38, -46)), champagne)


# ---------------------------------------------------------------- OKNO: witraż między ramionami sąsiednich pylonów, środek na styku modułów
# Od z = −1590 w dół rury instalacji wychodzą przed pylony (y do −1194), więc okno kończy się nad nimi i wygląda, jakby je zasilały.
SZKLO = [(-334, -1552), (334, -1552), (298, -1405), (48, -965), (-48, -965), (-298, -1405)]
# Port R01 ma szerszy otwór między żebrami (`zebra` w r01-kanal.py), więc własny obrys: szyba idzie za krzywizną ramion.
SZKLO_PORT = [(-380, -1552), (380, -1552), (364, -1273), (346, -1204), (296, -1140), (214, -1074), (50, -965), (-50, -965), (-214, -1074), (-296, -1140), (-346, -1204), (-364, -1273)]
OBRYS = [SZKLO]                  # obrys budowanego okna
OK_Y, OK_Z0, OK_Z1 = -1256, -1552, -965


def odsun(poly, d):
    """Wielokąt wypukły (CCW w x, z) odsunięty na zewnątrz o d."""
    n = len(poly); w = []
    for i in range(n):
        (x0, z0), (x1, z1), (x2, z2) = poly[i - 1], poly[i], poly[(i + 1) % n]
        a = Vector((x1 - x0, z1 - z0)).normalized(); b = Vector((x2 - x1, z2 - z1)).normalized(); na, nb = Vector((a.y, -a.x)), Vector((b.y, -b.x)); m = (na + nb).normalized(); k = d / m.dot(na)
        w.append((x1 + m.x * k, z1 + m.y * k))
    return w


def pierscien(d0, d1, y0, y1, m, faza=0):
    """Rama między odsunięciami d0 < d1 obrysu szkła, od y0 (tył) do y1 (przód)."""
    S = OBRYS[0]; a, b, c = odsun(S, d0), odsun(S, d1), odsun(S, d1 - faza) if faza else None; n = len(a); v = []
    war = [(a, y0), (a, y1)] + ([(c, y1), (b, y1 - faza)] if faza else [(b, y1)]) + [(b, y0)]
    for p, y in war: v += [(x, y, z) for x, z in p]
    f = []; k = len(war)
    for j in range(k):
        q = (j + 1) % k
        for i in range(n): f.append((j * n + i, q * n + i, q * n + (i + 1) % n, j * n + (i + 1) % n))
    emit(v, [tuple(reversed(t)) for t in f], m)


def plat(poly, y0, y1, m):
    n = len(poly); v = [(x, y, z) for y in (y0, y1) for x, z in poly]
    emit(v, [tuple(range(n - 1, -1, -1))[::-1], tuple(range(n, 2 * n))[::-1]] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], m)


def polszer(z):
    p = sorted((c, x) for x, c in OBRYS[0] if x > 0)
    for (a, x), (b, y) in zip(p, p[1:]):
        if a <= z <= b: return x + (y - x) * (z - a) / (b - a)
    return 0


def okno_szyba():
    pas = sorted({c for _, c in OBRYS[0]})
    for a, b in zip(pas, pas[1:]):
        p, q = polszer(a), polszer(b); t = lambda z: (z - OK_Z0) / (OK_Z1 - OK_Z0)
        szyba([(p, OK_Y, a), (-p, OK_Y, a), (-q, OK_Y, b), (q, OK_Y, b)], [(-p, t(a)), (p, t(a)), (q, t(b)), (-q, t(b))])


def okno(L):
    Y = OK_Y; plat(odsun(OBRYS[0], 18), Y - 40, Y - 3, graphite); pierscien(-1 if L else 5, 22, Y - 40, Y + 16, porcelain, 0 if L == 2 else 6)
    if L == 2: return
    # maswerk: wschodzące słońce Terra Novy — łuk i promienie w szczycie, dwa słupki i rygle niżej
    def pret(a, b, w, m=champagne, wys=6): beam((a[0], Y + wys / 2, a[1]), (b[0], Y + wys / 2, b[1]), w if abs(a[1] - b[1]) > abs(a[0] - b[0]) * 3 else wys, m, wys if abs(a[1] - b[1]) > abs(a[0] - b[0]) * 3 else w)
    r0 = 128; sr = (0, -1405); n = 20 if L == 0 else 8
    luk = [(sr[0] + r0 * cos(pi * i / n), sr[1] + r0 * sin(pi * i / n)) for i in range(n + 1)]
    for a, b in zip(luk, luk[1:]): pret(a, b, 5)
    w = polszer(-1405); pret((-w, -1405), (w, -1405), 7)
    for k in range(7):
        t = pi * (k + 1) / 8; dx, dz = cos(t), sin(t); r = r0
        while r < 480 and abs(dx * r) < polszer(min(sr[1] + dz * r, -965.001)) and sr[1] + dz * r < -965: r += 2
        pret((dx * r0, sr[1] + dz * r0), (dx * r, sr[1] + dz * r), 4)
    if L: return
    pierscien(0, 1.6, Y - 3, Y + 2.2, graphite); pierscien(1.6, 5.2, Y - 3, Y + 6, brass); pierscien(5.2, 7, Y - 3, Y + 9, strip)
    pierscien(12.4, 15, Y + 15.4, Y + 17.6, brass)
    # parapet z pomostem i oprawami, dachówki pod gzymsem, kotwy w pylonach
    P = polszer(-1552) + 26
    pas_x(-P, P, [(Y - 38, -1599), (Y + 30, -1599), (Y + 34, -1593), (Y + 34, -1578), (Y + 22, -1573), (Y - 38, -1573)], porcelain)
    pas_x(-P, P, [(Y + 33.4, -1588), (Y + 35.6, -1588), (Y + 35.6, -1584), (Y + 33.4, -1584)], brass)
    pas_x(-P + 4, P - 4, [(Y - 10, -1600.6), (Y + 18, -1600.6), (Y + 18, -1598.6), (Y - 10, -1598.6)], strip)
    for h in (6, 11): line([(-P - 2, Y + 32, -1578 + h), (P + 2, Y + 32, -1578 + h)], .8, brass)
    for i in range(30): x = -P + 4 + i * (2 * P - 8) / 29; beam((x, Y + 32, -1578), (x, Y + 32, -1566.6), .8, titan)
    for s in (-1, 1):
        for z in (-1520, -1450, -1300, -1130):
            w = polszer(z) + 20; beam((s * (w - 8), Y - 16, z), (s * (w + 26), Y - 20, z), 14, titan, 11); beam((s * (w - 2), Y + 10, z), (s * (w + 11), Y + 6, z), 7, brass, 5)
        for z in (-1530, -1455): block(s * (polszer(z) + 13), Y + 17, z, 7, 3, 34, soft, 1.5)
    block(0, Y + 14, -957, 74, 26, 20, champagne, 9, 3); drum(0, Y + 27, -946, 9, 6, brass, 20); drum(0, Y + 27, -940, 6.4, 2, polar, 20)


def w_porcie(f):
    """Ten sam witraż na obrysie portu."""
    def g(*a): OBRYS[0] = SZKLO_PORT; f(*a); OBRYS[0] = SZKLO
    return g


# ---------------------------------------------------------------- KORONA: czoło nawisu nad miastem, pochylone ku kanałowi w dole
# Początek = krawędź dachu (`naDachu(s, 0)`); czoło okapu ma y = 346, z od −404 do −41, na nim dwa pasma lamp, które ekran przejmuje.
KO = Skos(357, -396, -17, 330)


def korona(L):
    S, H = KO, KO.wys; a, b = -POL, POL
    if L == 2:
        pas_x(a, b, S.prof((-34, -10), (-34, 14), (-3, 14), (-3, -10)), porcelain); pas_x(a, b, S.prof((H + 3, -100), (H + 3, 16), (H + 40, 16), (H + 40, -100)), porcelain)
        pas_x(a, b, S.prof((-3, -10), (-3, -4), (H + 3, -4), (H + 3, -96)), graphite); return
    pas_x(a, b, S.prof((-3, -10), (-3, -5), (H + 3, -5), (H + 3, -102)), graphite)
    pas_x(a, b, S.prof((-44, -10), (-44, 2), (-32, 20), (-10, 20), (-3, 10), (-3, -10)), porcelain)
    pas_x(a, b, S.prof((H + 3, -108), (H + 3, 10), (H + 12, 24), (H + 34, 24), (H + 46, 10), (H + 46, -128)), porcelain)
    if L == 1: return
    pas_x(a, b, S.prof((-3.4, -5), (-3.4, 4), (1, 2), (1, -5)), graphite); pas_x(a, b, S.prof((H - 1, -5), (H - 1, 2), (H + 3.4, 4), (H + 3.4, -5)), graphite)
    pas_x(a, b, S.prof((-23, 19.4), (-23, 22.4), (-18, 22.4), (-18, 19.4)), brass); pas_x(a, b, S.prof((H + 21, 23.4), (H + 21, 26.4), (H + 26, 26.4), (H + 26, 23.4)), brass)
    pas_x(a, b, S.prof((-45.6, -6), (-45.6, 1), (-43.4, 1), (-43.4, -6)), strip); pas_x(a, b, S.prof((H + 2, 11), (H + 2, 15), (H + 4.4, 17), (H + 4.4, 11)), soft)
    pas_x(a, b, S.prof((H + 46, -110), (H + 46, -20), (H + 49, -20), (H + 49, -110)), vent)
    pas_x(a, b, S.prof((-39, 18), (-39, 44), (-36.4, 44), (-36.4, 18)), titan)
    for h in (-22, -29): line([(a, *S(h, 42.6)), (b, *S(h, 42.6))], 1.2, brass)
    for i in range(24):
        x = a + (b - a) * (i + .5) / 24; beam((x, *S(-37, 42.6)), (x, *S(-21, 42.6)), 1.2, titan)
        if i % 2: beam((x, *S(-38, 41)), (x, *S(-42, 6)), 3.4, champagne)
    for i in range(6):
        x = a + (b - a) * (i + .5) / 6; pas_x(x - 46, x + 46, S.prof((H + 46, -96), (H + 46, -34), (H + 62, -42), (H + 62, -88)), champagne)
        pas_x(x - 38, x + 38, S.prof((H + 51, -37), (H + 51, -35.4), (H + 57, -38.6), (H + 57, -40.2)), vent); drum(x, *S(H + 60, -64), 11, 7, graphite, 16)
    for x in (a + 6, b - 6): pas_x(x - 6, x + 6, S.prof((-40, -10), (-40, 21), (H + 42, 25), (H + 42, -100)), champagne)


# ---------------------------------------------------------------- PAŁACE ARKADII: szkło elewacji między gzymsami balkonów
_ark = {k: v for k, v in vars(W).items() if not k.startswith('__')}
exec(compile((KAT / 'r01-arkadia.py').read_text(encoding='utf-8'), 'r01-arkadia.py', 'exec'), _ark)
Plan, PIETRO = _ark['ark_Plan'], _ark['PIETRO_TN']


def balkon_z(plan, z, nr, uskok, t):
    """Wysokość płyty balkonu wzdłuż elewacji — ten sam uskok co `ark_balkon`."""
    prog = .23 + .125 * ((nr + plan.typ) % 5); ds = 1 if nr % 2 == 0 else -1; u = max(0, min(1, (t - prog) * 12 + .5)); return z + uskok * PIETRO * ds * (u * u * (3 - 2 * u) - .5)


def elewacja(plan, z0, z1, balkony, Z0, Z1, L=0):
    """Pasma szkła od z0 do z1 przecięte balkonami [(z, nr, uskok)], z listwą diod przy każdej krawędzi."""
    ts = sorted(set([round(j / plan.n, 5) for j in range(plan.n + 1)] + [round(.23 + .125 * ((nr + plan.typ) % 5) + j / 48, 5) for _, nr, _ in balkony for j in (-2, -1, 1, 2)]))
    ts = [t for i, t in enumerate(ts) if 0 <= t <= 1 and (not i or t - ts[i - 1] > .004)]
    X = [plan.x0 + plan.r + (plan.x1 - plan.x0 - 2 * plan.r) * t for t in ts]; Yl = [plan.lico(x) + 5.4 for x in X]
    kraw = [[z0] * len(ts)] + [[balkon_z(plan, z, nr, us, t) for t in ts] for z, nr, us in balkony] + [[z1] * len(ts)]
    for k in range(len(kraw) - 1):
        d = [q + (3.4 if k else 0) for q in kraw[k]]; g = [q - (8.2 if k < len(kraw) - 2 else 0) for q in kraw[k + 1]]
        for i in range(len(ts) - 1):
            v = lambda z: (z - Z0) / (Z1 - Z0)
            szyba([(X[i + 1], Yl[i + 1], d[i + 1]), (X[i], Yl[i], d[i]), (X[i], Yl[i], g[i]), (X[i + 1], Yl[i + 1], g[i + 1])],
                  [(-X[i + 1], v(d[i + 1])), (-X[i], v(d[i])), (-X[i], v(g[i])), (-X[i + 1], v(g[i + 1]))])
            for q, zz in ((d, -1.6), (g, .2)): beam((X[i], Yl[i] - .8, q[i] + zz + .7), (X[i + 1], Yl[i + 1] - .8, q[i + 1] + zz + .7), 2.6, graphite, 1.6)

    # zaokrąglone narożniki budynku: bez balkonów, więc obraz idzie za róg jednym pasem przez całą wysokość
    v = lambda z: (z - Z0) / (Z1 - Z0); g = z1 + .4; d = z0
    for zn, x_, kr in ((-1, plan.x0, X[0]), (1, plan.x1, X[-1])):
        p = []
        for j in range(8):
            k = math.radians(84) * j / 7; x = x_ - zn * plan.r + zn * (plan.r + 5.4) * sin(k); xs = max(plan.x0, min(plan.x1, x)); p.append((x, plan.os(xs) + plan.glebokosc(xs) - plan.r + (plan.r + 5.4) * cos(k), -kr - zn * plan.r * k))
        for q0, q1 in zip(p, p[1:]):
            L_, P_ = (q0, q1) if zn < 0 else (q1, q0)                       # L_ — bliżej lewej strony patrzącego (+X)
            szyba([(L_[0], L_[1], d), (P_[0], P_[1], d), (P_[0], P_[1], g), (L_[0], L_[1], g)], [(L_[2], v(d)), (P_[2], v(d)), (P_[2], v(g)), (L_[2], v(g))])
            for zz in (d - 1.6, g + .2): beam((L_[0], L_[1] - .8, zz + .7), (P_[0], P_[1] - .8, zz + .7), 2.6, graphite, 1.6)


def helios():
    p = PIETRO; elewacja(Plan(0, -810, 805, 218, 2, 122, 20), 14 * p + 5, 110 * p - 16, [(j * p, i, 6) for i, j in enumerate((25, 39, 53, 67, 81, 95))], 14 * p, 110 * p)


def forum():
    p = PIETRO; Z1 = 89 * p; z = (0, Z1)
    elewacja(Plan(1, -835, 830, 220, 9, 112, 20), 30, 28 * p - 14, [(14 * p, 2, 4)], *z); elewacja(Plan(1, -818, 819, 177, -15, 98, 20), 28 * p + 5, 52 * p - 14, [(39 * p, 1, 4)], *z)
    for nr, (a, b) in enumerate(((-798, -293), (293, 798))): elewacja(Plan(1, a, b, 145, -18, 96, 7), 52 * p + 5, 89 * p - 14, [(63 * p, nr, 5), (75 * p, nr + 1, 5)], *z)


def selene():
    p = PIETRO; z = (0, 111 * p)
    for i, (pl, z0, z1) in enumerate(((Plan(2, -827, 827, 213, 0, 92, 20), 0, 31 * p), (Plan(2, -656, 614, 172, -17, 84, 17), 31 * p, 66 * p), (Plan(2, -328, 305, 147, -35, 95, 11), 66 * p, 111 * p))):
        elewacja(pl, max(28, z0 + 5), z1 - 14, [(z0 + 10 * p, i, 5), (z0 + 21 * p, i + 1, 5)] if i else [(z0 + 21 * p, i + 1, 5)], *z)


# ---------------------------------------------------------------- PROPORZEC: pionowa chorągiew na płaskiej elewacji wieżowca
# Taśma haseł idzie w górę wieży: metry czytania rosną z wysokością, „wysokość” obrazu to szerokość pasa. Początek w środku dolnej krawędzi
# szkła, y = 0 na elewacji; dwa rozmiary, miejsca na każdym typie wieży w src/data/propagandaCiagi.js.
def proporzec(w, h):
    def zrob(L):
        for s in (-1, 1):
            block(s * (w / 2 + 1.3), 1.4, -3, 2.6, 4.4, h + 6, porcelain, .7); block(s * (w / 2 + 1.3), 3.8, 0, .8, .8, h, brass)
            for i in range(5): beam((s * (w / 2 + 1.3), -3, h * (i + .5) / 5), (s * (w / 2 + 1.3), 1, h * (i + .5) / 5), 1.8, titan)
        block(0, 1, -.6, w + 2, 2.4, .6, graphite); block(0, .3, 0, w, 1.4, h, graphite)
        block(0, 1.6, -7, w + 6, 6, 4.4, porcelain, 1.6, .8); block(0, 4.8, -5.4, w, .7, 1, brass); block(0, 1.4, -7.8, w - 2, 3, .8, strip)
        block(0, 1.6, h + 2.6, w + 6, 6.4, 5, porcelain, 1.6, 1.2); drum(0, 2, h + 7.6, w * .16, 1.4, brass, 14); drum(0, 2, h + 9, w * .11, .8, strip, 14)
    return zrob, lambda: szyba([(w / 2, 1.9, 0), (-w / 2, 1.9, 0), (-w / 2, 1.9, h), (w / 2, 1.9, h)], [(0, 1), (0, 0), (h, 0), (h, 1)])


# ---------------------------------------------------------------- BRAMA: wstęga na łuku portalu G, od stopy filara do godła i z powrotem
# Łuk z r01-portal.py: środki naroży (±1180, 770), kliny ceramiczne r 1063…1498 z licem 2492 m przed progiem. Ekran zajmuje środek klinów.
BR0, BR1, BR_WYS = 1172, 1392, 220
BR_DL = 1180 + pi / 2 * (BR0 + BR1) / 2 + 1290


def luk_bramy(q, r):
    """Punkt łuku: q — metry od zwornika po osi wstęgi (minus = lewa strona patrzącego z przodu, czyli +X), r — promień; (x, z, u, t) jak w ptl21_tor."""
    zn, a = (1 if q < 0 else -1), abs(q); rm = (BR0 + BR1) / 2
    if a <= 1180: return zn * a, 770 + r, 0
    k = (a - 1180) / rm
    if k <= pi / 2: return zn * (1180 + r * sin(k)), 770 + r * cos(k), sin(k)
    return zn * (1180 + r), 770 - (a - 1180 - rm * pi / 2), 1


def brama_lico():
    """Dwa łuki: od strony kosmosu (czoło portalu) i od strony kanału (to samo czoło odwrócone i spłaszczone jak w ptl21_sekcja)."""
    ods = [1330 + (BR_DL - 1330) * i / 34 for i in range(35)]
    for kanal in (0, 1):
        def p(q, r):
            x, z, u = luk_bramy(q, r); y = 2499 * (1 - .093 * u ** 4); return (-x, 3020 - y * (1360 / 2440), z) if kanal else (x, 10500 + y, z)
        for znak_ in (-1, 1):
            for a, b in zip(ods, ods[1:]):
                q0, q1 = (-b, -a) if znak_ < 0 else (a, b); szyba([p(q0, BR0), p(q1, BR0), p(q1, BR1), p(q0, BR1)], [(q0, 0), (q1, 0), (q1, 1), (q0, 1)])


def brama(L):
    n = 34 if L == 0 else 12; ods = [1322 + (BR_DL + 8 - 1322) * i / n for i in range(n + 1)]
    for kanal in (0, 1):
        def p(q, r, w):
            x, z, u = luk_bramy(q, r); y = (2490 + w) * (1 - .093 * u ** 4); return (-x, 3020 - y * (1360 / 2440), z) if kanal else (x, 10500 + y, z)
        for zn in (-1, 1):
            for r0, r1, w0, w1, m in ((BR0 - 17, BR0 - 2, -6, 20, porcelain), (BR1 + 2, BR1 + 17, -6, 20, porcelain), (BR0 - 11, BR0 - 7, 19, 23, brass), (BR1 + 7, BR1 + 11, 19, 23, brass), (BR0 - 2, BR1 + 2, -8, 4, graphite)):
                if L and m is brass: continue
                pr = [(r0, w0), (r1, w0), (r1, w1), (r0, w1)]; v = [p(zn * q, r, w) for q in ods for r, w in pr]; f = [(0, 1, 2, 3), tuple(len(v) - 4 + i for i in (3, 2, 1, 0))]
                for j in range(0, len(v) - 4, 4):
                    for i in range(4): f.append((j + i, j + 4 + i, j + 4 + (i + 1) % 4, j + (i + 1) % 4))
                emit(v, f if (zn > 0) != bool(kanal) else [tuple(reversed(q)) for q in f], m)
            if L == 0:
                for i, q in enumerate(ods[::2]):
                    for r, m, w in ((BR0 - 9, strip, 24), (BR1 + 9, soft, 24)): a, b = p(zn * (q - 14), r, w), p(zn * (q + 14), r, w); beam(a, b, 5, m, 3)


# ---------------------------------------------------------------- NIEBO: sztuczne niebo na podsufitce nawisu, dla mieszkańców pod nim
# Podsufitka leży 472 m pod krawędzią dachu, od −2233 do +130 m od niej (nawierzchnia21.js); początek modułu jak w koronie.
NB_Y0, NB_Y1, NB_Z = -2060, 40, -481


def niebo_lico(): szyba([(POL, NB_Y0, NB_Z), (-POL, NB_Y0, NB_Z), (-POL, NB_Y1, NB_Z), (POL, NB_Y1, NB_Z)], [(-POL, 0), (POL, 0), (POL, 1), (-POL, 1)])


def niebo(L):
    for i in range(4): block(-POL + 946 * (i + .5) / 4, (NB_Y0 + NB_Y1) / 2, NB_Z - 9, 11 if L == 0 else 16, NB_Y1 - NB_Y0, 17, porcelain)
    for i in range(6 if L == 0 else 3):
        y = NB_Y0 + (NB_Y1 - NB_Y0) * i / (5 if L == 0 else 2); block(0, y, NB_Z - 14, 946, 16, 22, champagne)
        if L == 0:
            for j in range(4): block(-POL + 946 * j / 4 + 118, y, NB_Z - 16, 120, 5, 2.4, strip)
            for j in range(4): drum(-POL + 946 * (j + .5) / 4, y, NB_Z - 22, 15, 9, brass, 16); drum(-POL + 946 * (j + .5) / 4, y, NB_Z - 24, 10, 2.2, polar, 16)


# ---------------------------------------------------------------- PORTAL: łuk dworca nad kanałem w porcie R01 (r01-tunel.py, `krzywa` i `portal`)
# Początek modułu = lico portalu na osi kanału, przód ku −X. Ceramiczny pierścień klińców ma ods 133…231 i lico 3 m za początkiem, ekran zajmuje
# go w całości. Zwornik (|y| < 188, lico +1) przerywa wstęgę u szczytu. Nogi kończą się nad oprawami krawędzi kanału.
PT_R, PT_SZ, PT_Z, PT0, PT1, PT_L, PT_DOL, PT_X = 824, 752, 738, 118, 262, 212, -540, -10
PT_RM = PT_R + (PT0 + PT1) / 2; PT_DL = PT_SZ + pi / 2 * PT_RM + PT_Z - PT_DOL


def luk_portalu(q, ods):
    """(y, z) punktu wstęgi: q — metry od szczytu, minus = lewa strona patrzącego (+Y); ods — odległość od światła tunelu."""
    zn, a, r = (1 if q < 0 else -1), abs(q), PT_R + ods; k = (a - PT_SZ) / PT_RM
    if k <= 0: return zn * a, PT_Z + r
    if k <= pi / 2: return zn * (PT_SZ + r * sin(k)), PT_Z + r * cos(k)
    return zn * (PT_SZ + r), PT_Z - (a - PT_SZ - PT_RM * pi / 2)


def podzial_portalu(n):
    """Podziały wstęgi od zwornika do stopy; gęste na łuku, na prostych po jednym."""
    k = PT_SZ + PT_RM * pi / 2; return [PT_L] + [PT_SZ + PT_RM * pi / 2 * i / n for i in range(n + 1)] + [(k + PT_DL) / 2, PT_DL]


def portal_lico():
    for zn in (-1, 1):
        o = podzial_portalu(20)
        for a, b in zip(o, o[1:]):
            q0, q1 = (-b, -a) if zn < 0 else (a, b); szyba([(PT_X, *luk_portalu(q, h)) for q, h in ((q0, PT0), (q1, PT0), (q1, PT1), (q0, PT1))], [(q0, 0), (q1, 0), (q1, 1), (q0, 1)])


def portal(L):
    o = podzial_portalu(20 if L == 0 else 7); o[0] -= 6; o[-1] += 6; X = PT_X
    def wstega(zn, r0, r1, x0, x1, m, od=0, do=None):
        pk = [o[0] + od] + o[1:-1] + [o[-1] if do is None else do]; pr = [(r0, x0), (r1, x0), (r1, x1), (r0, x1)]; v = [(x, *luk_portalu(zn * q, r)) for q in pk for r, x in pr]; f = [(0, 1, 2, 3), tuple(len(v) - 4 + i for i in (3, 2, 1, 0))]
        for j in range(0, len(v) - 4, 4): f += [(j + i, j + 4 + i, j + 4 + (i + 1) % 4, j + (i + 1) % 4) for i in range(4)]
        emit(v, f if zn < 0 else [tuple(reversed(t)) for t in f], m)
    for zn in (-1, 1):
        for r0, r1, x0, x1, m in ((PT0 - 2, PT1 + 2, 40, X + 4, graphite), (PT0 - 20, PT0 - 2, 44, X - 12, porcelain), (PT1 + 2, PT1 + 20, 60, X - 12, porcelain), (PT0 - 13, PT0 - 9, X - 11, X - 15, brass), (PT1 + 9, PT1 + 13, X - 11, X - 15, brass)):
            if L and m is brass: continue
            wstega(zn, r0, r1, x0, x1, m)
        # głowice wstęgi: przy zworniku i u stopy
        for q, d in ((o[0] - 7, 14), (o[-1] + 9, 18)):
            a = [luk_portalu(zn * (q + s * d / 2), r) for s, r in ((-1, PT0 - 24), (1, PT0 - 24), (1, PT1 + 24), (-1, PT1 + 24))]; v = [(x, *t) for x in (52, X - 16) for t in a]; f = [(0, 1, 2, 3), (7, 6, 5, 4)] + [(i, i + 4, (i + 1) % 4 + 4, (i + 1) % 4) for i in range(4)]
            emit(v, f if zn > 0 else [tuple(reversed(t)) for t in f], champagne)
        if L: continue
        wstega(zn, PT0 - 1.6, PT0 + 1, X + 5, X - 3, graphite); wstega(zn, PT1 - 1, PT1 + 1.6, X + 5, X - 3, graphite)
        n = 26                                                                    # oprawy na obu szynach i żebra osłony w rytmie klińców
        for i in range(n):
            q = PT_L + (PT_DL - PT_L) * (i + .5) / n
            for h, m in ((PT0 - 6, strip), (PT1 + 6, soft)): beam((X - 13, *luk_portalu(zn * (q - 16), h)), (X - 13, *luk_portalu(zn * (q + 16), h)), 5, m, 3)
            for h0, h1 in ((PT0 - 26, PT0 - 20), (PT1 + 20, PT1 + 27)): beam((18, *luk_portalu(zn * q, h0)), (18, *luk_portalu(zn * q, h1)), 34, titan, 9)
        for h in (PT0 + 36, PT1 - 36): beam((X - 17, *luk_portalu(zn * (o[-1] + 9), h - 10)), (X - 17, *luk_portalu(zn * (o[-1] + 9), h + 10)), 4, aqua, 3)


# ---------------------------------------------------------------- SKLEPIENIE: niebo na łuku tunelu pod dworcem, między wręgami co 440 m
# Moduł = jedna strona jednego przęsła, ściana przy −Y jak w kanale. Betonowa skorupa ma r 900 ze środkiem (±752, 738), ekran wisi 12 m przed nią.
# Od ściany z oknami (gzyms na z = 722) do belki z oprawami przy |y| = 728; wręgi zajmują po 21 m z każdej strony.
# Podłużna belka przyczółka (|y| 1050…1670, z od 1516) wychodzi przed skorupę, więc obraz dzieli się na dwa pola z własnymi ramami.
SK_R, SK_X, SK_A, SK_B = 888, 184, math.radians(3.6), math.radians(87.2)
SK_POLA = ((SK_A, math.radians(60.0)), (math.radians(71.8), SK_B))


def sk(a, r=SK_R): return (-(752 + r * cos(a)), 738 + r * sin(a))


def sklepienie_lico():
    t = lambda a: (a - SK_A) / (SK_B - SK_A)
    for (A, B), n in zip(SK_POLA, (13, 4)):
        k = [A + (B - A) * i / n for i in range(n + 1)]
        for a, b in zip(k, k[1:]): szyba([(SK_X, *sk(a)), (-SK_X, *sk(a)), (-SK_X, *sk(b)), (SK_X, *sk(b))], [(-SK_X, t(a)), (SK_X, t(a)), (SK_X, t(b)), (-SK_X, t(b))])


def sklepienie(L):
    def zebro(A, B, n, x0, x1, r0, r1, m):
        k = [A + (B - A) * i / n for i in range(n + 1)]
        for a, b in zip(k, k[1:]):
            v = [(x, *sk(t, r)) for t in (a, b) for x, r in ((x0, r0), (x1, r0), (x1, r1), (x0, r1))]; emit(v, [(0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0), (0, 1, 2, 3), (7, 6, 5, 4)], m)
    def rygiel(a, da, r0, r1, m, w=SK_X):
        v = [(x, *sk(t, r)) for x in (-w, w) for t, r in ((a - da, r0), (a + da, r0), (a + da, r1), (a - da, r1))]; emit(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m)
    for (A, B), n0, n1, szp in zip(SK_POLA, (13, 4), (4, 1), (3, 1)):
        n = n1 if L else n0
        for s in (-1, 1):
            a, b = sorted((s * SK_X, s * (SK_X + 11))); zebro(A, B, n, a, b, SK_R + 14, SK_R - 9, graphite if L else porcelain)
            if not L: a, b = sorted((s * (SK_X + 3), s * (SK_X + 6))); zebro(A, B, n, a, b, SK_R - 8.6, SK_R - 11, brass)
        for a, zn in ((A, -1), (B, 1)): rygiel(a + zn * .013, .013, SK_R + 14, SK_R - 12, porcelain, SK_X + 11)
        if L: continue
        rygiel(A - .012, .004, SK_R - 11.6, SK_R - 13.6, strip, SK_X - 6); rygiel(B + .012, .003, SK_R - 11.6, SK_R - 13.6, soft, SK_X - 6)
        for j in range(1, szp + 1): rygiel(A + (B - A) * j / (szp + 1), .0022, SK_R + 1, SK_R - 4, champagne)       # szprosy
        for x in (-SK_X / 3, SK_X / 3): zebro(A, B, n, x - 1.6, x + 1.6, SK_R + 1, SK_R - 3.4, champagne)
        for s in (-1, 1):
            for j in range(szp + 1): a = A + (B - A) * (j + .5) / (szp + 1); beam((s * (SK_X + 6), *sk(a, SK_R + 2)), (s * (SK_X + 12), *sk(a, SK_R + 2)), 26, titan, 9)      # uchwyty na wręgach


MODULY = {'Zlacze': (lambda L: gzyms(L, ZL_ODC, False), lambda: skos_szyba(GZ, ZL_ODC, GZ.wys), 2),
          'Witraz': (w_porcie(okno), w_porcie(okno_szyba), 2), 'Portal': (portal, portal_lico, 2), 'Sklepienie': (sklepienie, sklepienie_lico, 2),
          'Gzyms': (gzyms, lambda: skos_szyba(GZ, GZ_ODC, GZ.wys), 3), 'Okno': (okno, okno_szyba, 3), 'Korona': (korona, lambda: skos_szyba(KO, ((-POL, POL),), KO.wys), 3),
          'Helios': (helios, None, 1), 'Forum': (forum, None, 1), 'Selene': (selene, None, 1), 'Proporzec': (*proporzec(24, 150), 1), 'ProporzecD': (*proporzec(38, 236), 1), 'Brama': (brama, brama_lico, 2), 'Niebo': (niebo, niebo_lico, 2)}

if __name__ == '__main__':
    arg = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(); ob = []
    for n in (arg[1].split(',') if len(arg) > 1 else MODULY):
        rama, szkla, poz = MODULY[n]
        if szkla:
            szkla(); o, pr = zloz_lico('Lico-' + n, {'Brama': 110, 'Niebo': 160, 'Korona': 40, 'Okno': 36, 'Witraz': 40, 'Portal': 72, 'Sklepienie': 110}.get(n, 24)); ob.append(o)
            for L in range(poz): rama(L); ob.append(zloz(f'Rama-{n}-{L}', pr))
        else:                                                                     # pałac: listwy i szkło powstają razem
            rama(); bufor = [list(t) for t in (V, F, M)]; V.clear(); F.clear(); M.clear(); o, pr = zloz_lico('Lico-' + n); ob.append(o)
            V.extend(bufor[0]); F.extend(bufor[1]); M.extend(bufor[2]); s = model(f'Rama-{n}-0', 60, 34); u = s.data.uv_layers.new(name='UVMap'); ob.append(s)
            for l in s.data.loops: u.data[l.index].uv = (.55, 1 + s.data.vertices[l.vertex_index].co.x)
    bpy.ops.object.select_all(action='DESELECT')
    for o in ob: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(Path(arg[0]).resolve()), export_format='GLB', use_selection=True, export_yup=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_texcoords=True)
    print('zapis', arg[0], Path(arg[0]).stat().st_size // 1024, 'kB', flush=True)
