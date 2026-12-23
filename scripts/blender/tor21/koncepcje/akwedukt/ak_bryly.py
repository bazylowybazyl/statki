# AKWEDUKT · bryły podstawowe: profile ciągnięte wzdłuż toru, łuki, przemiecenia, arkady, balustrady, cewki. Metry, układ toru.
# Umowa: profil otwarty (y, z) idzie tak, żeby zewnętrze leżało po lewej (wierzch: w stronę +Y); profile zamknięte porządkuje `zew`.
import math
from math import sin, cos, pi, sqrt, hypot
import warsztat as w

STYK = 946.0

# ── Barwy własne: kamień, mosiądz, emalia i przygaszone światła (kody z kontraktu) ──
# Kamień ma trzy wartości, żeby bryły się rozdzielały; mechanika siedzi we wnękach i jest ciemna; mosiądz tylko na złączach i uzwojeniach.
marmur = w.nowy_kolor('AK • marmur', (.645, .585, .485))
marmur2 = w.nowy_kolor('AK • marmur w klińcach', (.545, .492, .405))
kosc = w.nowy_kolor('AK • kość', (.445, .405, .338))
trawertyn = w.nowy_kolor('AK • trawertyn', (.305, .275, .228))
bazalt = w.nowy_kolor('AK • bazalt', (.040, .049, .062))
lupek = w.nowy_kolor('AK • łupek', (.092, .106, .124))
lapis = w.nowy_kolor('AK • emalia', (.012, .040, .062))
mosiadz = w.nowy_kolor('AK • mosiądz stary', (.50, .285, .088), .17)
braz = w.nowy_kolor('AK • brąz', (.215, .125, .052), .17)
zielen = w.nowy_kolor('AK • zieleń', (.040, .105, .052))
zar = w.nowy_kolor('AK • ciepła linia', (.80, .40, .120), .81)
zar2 = w.nowy_kolor('AK • ciepła linia cicha', (.36, .175, .050), .81)
kabina = w.nowy_kolor('AK • wnętrze', (.95, .50, .19), .61)
kabina2 = w.nowy_kolor('AK • wnętrze ciche', (.50, .25, .085), .61)
kabina3 = w.nowy_kolor('AK • ościeże w świetle lamp', (.46, .245, .092), .61)
prad = w.nowy_kolor('AK • prąd', (.055, .46, .62), 1.0)
prad2 = w.nowy_kolor('AK • prąd cichy', (.018, .15, .21), 1.0)
bursztyn = w.nowy_kolor('AK • bursztyn', (1.0, .36, .03), .81)
czerwien = w.nowy_kolor('AK • pozycyjne', (1.0, .05, .02), .81)
szron = w.nowy_kolor('AK • światło dzienne', (.62, .74, .86), .85)


def czworokat(a, b, c, d, m): w.emit([a, b, c, d], [(0, 1, 2, 3)], m)
def wielokat(p, m): w.emit(list(p), [tuple(range(len(p)))], m)


class ramka:
    """Wszystko, co dodano w bloku `with`, przechodzi przez funkcję f(x, y, z); `odwroc` — odbicie, więc ściany zmieniają zwrot."""
    def __init__(self, f, odwroc=False): self.f, self.o = f, odwroc
    def __enter__(self): self.v, self.k = len(w.V), len(w.F); return self
    def __exit__(self, *_):
        w.V[self.v:] = [self.f(*p) for p in w.V[self.v:]]
        if self.o: w.F[self.k:] = [f[::-1] for f in w.F[self.k:]]


def lustro_x(s): return ramka(lambda x, y, z: (s * x, y, z), s < 0)
def lustro_y(s): return ramka(lambda x, y, z: (x, s * y, z), s < 0)
def przesun(dx=0, dy=0, dz=0): return ramka(lambda x, y, z: (x + dx, y + dy, z + dz))
def obrot_z(x0, y0, a): c, s = cos(a), sin(a); return ramka(lambda x, y, z: (x0 + (x - x0) * c - (y - y0) * s, y0 + (x - x0) * s + (y - y0) * c, z))
def ku_planecie(y0=0.0): return ramka(lambda x, y, z: (-x, 2 * y0 - y, z))     # pół obrotu: napis i godło czytane od strony toru


def _m(m, i, j=0):
    if callable(m): return m(i, j)
    return m[i % len(m)] if isinstance(m, (list, tuple)) else m


def zew(pr):
    """Profil zamknięty w kolejności, przy której `wyciag` i `przemiec` dają ściany na zewnątrz."""
    s = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pr, pr[1:] + pr[:1])); return pr[::-1] if s > 0 else list(pr)


def wyciag(pr, x0, x1, m, zam=False, czapki=False):
    """Profil (y, z) ciągnięty wzdłuż X. m — barwa, lista barw odcinków albo None na pominiętych."""
    if zam and not isinstance(m, (list, tuple)): pr = zew(pr)
    n = len(pr)
    for i in range(n if zam else n - 1):
        k = _m(m, i)
        if k is None: continue
        (y0, z0), (y1, z1) = pr[i], pr[(i + 1) % n]
        czworokat((x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1), k)
    if czapki:
        k = m if not isinstance(m, (list, tuple)) else m[0]
        wielokat([(x0, *p) for p in pr], k); wielokat([(x1, *p) for p in pr[::-1]], k)


def pudlo(x0, x1, y0, y1, z0, z1, m, dol=True, konce=True):
    """Prosta bryła bez ścian, których nie widać."""
    v = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    f = [(4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6)]
    if konce: f += [(1, 2, 6, 5), (3, 0, 4, 7)]
    if dol: f.append((3, 2, 1, 0))
    w.emit(v, f, m)


def tor_xz(cx, z0, rx, rz, a0, a1, n, y=0.0):
    """Łuk elipsy w płaszczyźnie XZ: ramki (punkt, promień na zewnątrz, +Y). Kąty w radianach od +X."""
    t = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n; nx, nz = rz * cos(a), rx * sin(a); d = hypot(nx, nz) or 1
        t.append(((cx + rx * cos(a), y, z0 + rz * sin(a)), (nx / d, 0, nz / d), (0, 1, 0)))
    return t


def tor_yz(pkt, x=0.0):
    """Łamana (y, z) w płaszczyźnie YZ: ramki (punkt, lewa strona biegu, +X)."""
    t = []
    for i, (y, z) in enumerate(pkt):
        a, b = pkt[max(0, i - 1)], pkt[min(len(pkt) - 1, i + 1)]; dy, dz = b[0] - a[0], b[1] - a[1]; d = hypot(dy, dz) or 1
        t.append(((x, y, z), (0, -dz / d, dy / d), (1, 0, 0)))
    return t


def tor_3d(pkt, gora=(0, 0, 1)):
    """Łamana w przestrzeni: ramki (punkt, w górę prostopadle do biegu, w bok)."""
    t = []
    for i, p in enumerate(pkt):
        a, b = w.Vector(pkt[max(0, i - 1)]), w.Vector(pkt[min(len(pkt) - 1, i + 1)]); d = (b - a).normalized(); g = w.Vector(gora)
        bok = d.cross(g); bok = bok.normalized() if bok.length > 1e-4 else w.Vector((0, 1, 0)); t.append((tuple(p), tuple(bok.cross(d)), tuple(bok)))
    return t


def bezier(p0, p1, p2, p3, n):
    return [tuple((1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)) for t in (i / n for i in range(n + 1))]


def przemiec(tor, pr, m, zam=True, czapki=False, skala=None):
    """Profil (u, v) po ramkach (o, e1, e2): punkt = o + e1·u·skala(i)[0] + e2·v·skala(i)[1]. m — barwa, lista po bokach profilu
    albo funkcja (bok, odcinek)."""
    n = len(pr); V = []
    for i, (o, a, b) in enumerate(tor):
        su, sv = skala(i / (len(tor) - 1)) if skala else (1, 1)
        V += [tuple(o[k] + a[k] * u * su + b[k] * v * sv for k in range(3)) for u, v in pr]
    grupy = {}
    for j in range(len(tor) - 1):
        for i in range(n if zam else n - 1):
            k = _m(m, i, j)
            if k is None: continue
            a, b = j * n + i, j * n + (i + 1) % n; grupy.setdefault(k, []).append((a, b, b + n, a + n))
    if czapki:
        k = _m(m, 0, 0); grupy.setdefault(k, []).extend([tuple(range(n - 1, -1, -1)), tuple(range(len(V) - n, len(V)))])
    for k, f in grupy.items():
        uz = sorted({i for q in f for i in q}); nr = {a: b for b, a in enumerate(uz)}
        w.emit([V[i] for i in uz], [tuple(nr[i] for i in q) for q in f], k)


def rura(pkt, r, m, n=8, czapki=False):
    przemiec(tor_3d(pkt), [(r * cos(2 * pi * i / n), r * sin(2 * pi * i / n)) for i in range(n)], m, czapki=czapki)


def pierscien(x, y, z, r0, r1, m, n=32, sy=1.0, a0=0.0):
    """Płaski pierścień na posadzce (r0 = 0: krążek)."""
    k = [(cos(a0 + 2 * pi * i / n), sin(a0 + 2 * pi * i / n) * sy) for i in range(n)]
    if r0 <= 0: wielokat([(x + r1 * a, y + r1 * b, z) for a, b in k], m); return
    v = [(x + r * a, y + r * b, z) for r in (r0, r1) for a, b in k]
    w.emit(v, [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], m)


def ramka_plaska(x0, x1, y0, y1, z, gr, m, gry=None):
    """Prostokątna rama inkrustacji na posadzce."""
    g = gr; h = gry or gr
    for a in ((x0, x1, y0, y0 + h), (x0, x1, y1 - h, y1), (x0, x0 + g, y0 + h, y1 - h), (x1 - g, x1, y0 + h, y1 - h)):
        czworokat((a[0], a[2], z), (a[1], a[2], z), (a[1], a[3], z), (a[0], a[3], z), m)


def plyta(x0, x1, y0, y1, z, m): czworokat((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), m)


def _osmiokat(a, b, s): return [(-a + s, -b), (a - s, -b), (a, -b + s), (a, b - s), (a - s, b), (-a + s, b), (-a, b - s), (-a, -b + s)]


def zwoj(x, y, z, a, b, s, g, m):
    """Płaski zwój ośmiokątny: połowy boków a × b, ścięcie s, szerokość g."""
    p, q = _osmiokat(a, b, s), _osmiokat(a - g, b - g, max(.1, s - g * .59))
    w.emit([(x + u, y + v, z) for u, v in p + q], [(i, (i + 1) % 8, (i + 1) % 8 + 8, i + 8) for i in range(8)], m)


def cewka(x, y, z, dx, dy, rama=None, uzw=None, rdzen=None, prosta=False):
    """Cewka stojana jak płytka posadzki: ceramiczna płyta, dwa zwoje biegnące owalem i ciemny rdzeń z kanałem chłodzenia; z = wierzch płyty."""
    a, b = dx / 2, dy / 2; pudlo(x - a, x + a, y - b, y + b, z - 9, z, rama or kosc, dol=False)
    e = min(a, b); s = e * .52
    zwoj(x, y, z + 1.0, a - e * .10, b - e * .10, s, e * .22, uzw or mosiadz)
    if not prosta: zwoj(x, y, z + 1.4, a - e * .40, b - e * .40, s * .62, e * .075, braz)
    q = _osmiokat(a - e * .54, b - e * .54, s * .42); wielokat([(x + u, y + v, z + 1.2) for u, v in q], rdzen or lapis)
    if a > b: plyta(x - a + e * .9, x + a - e * .9, y - e * .07, y + e * .07, z + 2.0, w.steel)
    else: plyta(x - e * .07, x + e * .07, y - b + e * .9, y + b - e * .9, z + 2.0, w.steel)


def balustrada(x0, x1, y, z, h=11.0, krok=11.8, m=None, por=None):
    """Słupki co `krok` i poręcz: trzymetrowa barierka jest z kamery gry niewidoczna, więc to barierka drogi technicznej (11 m)."""
    m = m or w.steel; n = max(1, round((x1 - x0) / krok)); r = .9
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n
        w.emit([(x + a * r, y + b * r, q) for q in (z, z + h) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m)
    pudlo(x0, x1, y - 1.5, y + 1.5, z + h, z + h + 2.2, por or m, konce=False)


def spoiny(a, b, krok=59.125, m=None, sz=1.5, x0=-STYK, x1=STYK, faza=.5):
    """Fugi między płytami: cienkie ciemne kreski w poprzek pasa od a = (y, z) do b. Dają skalę, w pędzie znikają."""
    n = round((x1 - x0) / krok)
    for i in range(n): x = x0 + (i + faza) * (x1 - x0) / n; l, r = max(-STYK, x - sz), min(STYK, x + sz); czworokat((l, *a), (r, *a), (r, *b), (l, *b), m or lupek)


def lampy(y, z, krok=118.25, h=7.0, m=None, strona=1):
    """Niskie słupki oświetlenia pomostu."""
    n = round(2 * STYK / krok)
    for i in range(n): x = -STYK + (i + .5) * 2 * STYK / n; pudlo(x - 1.4, x + 1.4, y - 1.4, y + 1.4, z, z + h, w.steel, dol=False); pudlo(x - 2.2, x + 2.2, y - 2.2, y + 2.2, z + h, z + h + 2.2, m or zar)


def gzyms(x0, x1, y, z, wysun, h, strona, m, m2=None, m3=None):
    """Gzyms wzdłuż toru: profil z listwą, wklęską i okapem, wystaje w stronę `strona` (−1 = ku planecie)."""
    s = strona; p = [(0, 0), (.18, 0), (.18, .16), (.42, .40), (.42, .52), (.86, .70), (1, .70), (1, .92), (.90, 1), (0, 1)]
    k = [m3 or m, m2 or m, m, m3 or m, m, m, m, m2 or m, m]
    q = [(y + s * a * wysun, z + b * h) for a, b in p]
    if s < 0: q, k = q, k
    else: q, k = q[::-1], k[::-1]
    # od dołu ku górze po stronie −Y zewnętrze leży po lewej; po stronie +Y odwrotnie
    wyciag(q, x0, x1, k)


def arkada(x0, n, krok, y, gl, z0, zs, z1, sz, m, m_wn=None, strona=-1, seg=6, rz=None, prog=0.0):
    """Rząd arkad w ścianie o licu y: od z0, nasada łuku zs, wierzch z1; otwór sz, głębokość gl w głąb (przeciwnie do `strona`)."""
    r = sz / 2; rz = rz or r; y1 = y - strona * gl; m_wn = m_wn or m; ym = y + (y1 - y) * prog      # `prog` — część ościeża z kamienia, dalej barwa wnętrza
    odc = [(y, ym, m), (ym, y1, m_wn)] if prog else [(y, y1, m_wn)]
    for i in range(n):
        cx = x0 + (i + .5) * krok; xl, xp = cx - krok / 2, cx + krok / 2
        def lico(a, b, c, d): czworokat(*((a, b, c, d) if strona < 0 else (d, c, b, a)), m)
        lico((xl, y, z0), (cx - r, y, z0), (cx - r, y, z1), (xl, y, z1)); lico((cx + r, y, z0), (xp, y, z0), (xp, y, z1), (cx + r, y, z1))
        pk = [(cx - r * cos(pi * j / seg), zs + rz * sin(pi * j / seg)) for j in range(seg + 1)]
        for (a, b), (c, d) in zip(pk, pk[1:]):
            lico((a, y, b), (c, y, d), (c, y, z1), (a, y, z1))
            for ya, yb, k in odc: czworokat((a, ya, b), (a, yb, b), (c, yb, d), (c, ya, d), k)
        for q in (-1, 1):
            for ya, yb, k in odc: czworokat((cx + q * r, ya, z0), (cx + q * r, yb, z0), (cx + q * r, yb, zs), (cx + q * r, ya, zs), k)


def sciana_nad_lukiem(tor, z1, y, m, strona=-1):
    """Pole między łukiem (ramki tor_xz) i poziomą krawędzią z1, lico na y."""
    for (a, _, _), (b, _, _) in zip(tor, tor[1:]):
        p = (a[0], y, a[2]), (b[0], y, b[2]), (b[0], y, z1), (a[0], y, z1); czworokat(*(p if (b[0] > a[0]) == (strona < 0) else p[::-1]), m)


def loft_x(sekcje, pr, m, czapki=True):
    """Kadłub wzdłuż X: sekcje (x, sy, sz, y0, z0) skalują profil (y, z) wokół (0, 0) i przesuwają go. m — barwa albo lista boków."""
    n = len(pr); V = [(x, y0 + sy * y, z0 + sz * z) for x, sy, sz, y0, z0 in sekcje for y, z in pr]
    for j in range(len(sekcje) - 1):
        for i in range(n):
            k = _m(m, i, j)
            if k is None: continue
            a, b = j * n + i, j * n + (i + 1) % n; w.emit([V[a], V[a + n], V[b + n], V[b]], [(0, 1, 2, 3)], k)
    if czapki:
        k = _m(m, 0, 0); wielokat(V[:n], k); wielokat(V[-n:][::-1], k)


def walec_x(x0, x1, y, z, r, m, n=16, czapki=True, m_cz=None):
    p = [(y + r * cos(-2 * pi * i / n), z + r * sin(-2 * pi * i / n)) for i in range(n)]
    wyciag(p, x0, x1, [m] * n, zam=True)
    if czapki: wielokat([(x0, *q) for q in p[::-1]], m_cz or m); wielokat([(x1, *q) for q in p], m_cz or m)


def polblok(hx, y0, y1, z0, z1, m, sc=0.0, hx1=None, y0g=None, y1g=None, gora=True, dol=False, styk=STYK):
    """Połowa filara przy styku x = +styk: od styk − hx do styku, bez ściany w płaszczyźnie styku. Wierzch może być węższy."""
    def obr(h, a, b, z):
        s = min(sc, h * .9, (b - a) * .45)
        return [(styk, a, z), (styk - h + s, a, z), (styk - h, a + s, z), (styk - h, b - s, z), (styk - h + s, b, z), (styk, b, z)]
    d, g = obr(hx, y0, y1, z0), obr(hx1 if hx1 is not None else hx, y0 if y0g is None else y0g, y1 if y1g is None else y1g, z1)
    w.emit(d + g, [(i, i + 6, i + 7, i + 1) for i in range(5)] + ([(11, 10, 9, 8, 7, 6)] if gora else []) + ([(0, 1, 2, 3, 4, 5)] if dol else []), m)


def loft_gladki(x0, x1, yc, z0, h, d, pr, m, nos, ogon, tepy=.55, rowki=(), n_nos=11, n_ogon=6, wznos=.20):
    """Opływowy kadłub: dziób zamyka się łagodnie na długości `nos`, rufa na `ogon` do pawęży o szerokości `tepy`. Rowki to
    prawdziwe wcięcia między płytami. m(bok, u, w_rowku) → barwa; u: −1 … 0 na rufie, 0 … 1 na dziobie, 0 na śródokręciu."""
    s = []
    for i in range(n_ogon + 1): u = 1 - i / n_ogon; k = 1 - (1 - tepy) * u ** 1.9; s.append((x0 + ogon * (1 - u), k, 1 - (1 - tepy) * .9 * u ** 2.2, wznos * .55 * u ** 2, -u, False))
    for x in rowki:
        for a, b in ((-1.6, 1.0), (-1.5, .972), (1.5, .972), (1.6, 1.0)): s.append((x + a, b, b, (1 - b) * .4, 0, b < 1))
    for i in range(n_nos + 1): u = i / n_nos; u1 = min(.995, u); s.append((x1 - nos * (1 - u), (1 - u1 ** 2.1) ** .72, (1 - u1 ** 2.5) ** .66, wznos * u ** 2.2, u, False))
    n = len(pr); V = [(x, yc + h * a * y, z0 + d * c + d * b * z) for x, a, b, c, _, _ in s for y, z in pr]
    for j in range(len(s) - 1):
        for i in range(n):
            k = m(i, (s[j][4] + s[j + 1][4]) / 2, s[j][5] and s[j + 1][5], j)
            if k is None: continue
            a, b = j * n + i, j * n + (i + 1) % n; czworokat(V[a], V[a + n], V[b + n], V[b], k)
    wielokat(V[:n], w.graphite); wielokat(V[-n:][::-1], m(n // 2, 1, False, 0))
    return s


def tarcza_x(x, y, z, r, strona, m=None):
    """Czoło zawiasu w płaszczyźnie YZ: pierścienie i śruby zamiast gładkiego krążka."""
    with ramka(lambda a, b, c: (x + strona * c, y + a, z + b), strona < 0):
        pierscien(0, 0, .3, r * .80, r, m or mosiadz, 18); pierscien(0, 0, .1, r * .46, r * .80, w.graphite, 18); pierscien(0, 0, .5, r * .22, r * .46, mosiadz, 14); pierscien(0, 0, .3, 0, r * .22, w.steel, 10)
        for i in range(6): a = i * pi / 3; pierscien(r * .63 * cos(a), r * .63 * sin(a), .6, 0, r * .075, w.steel, 6)


def gotowe(nazwa, rodzaj=None, kat=34.0, **cechy):
    """`w.czesc` z wygładzonymi normalnymi: ściany schodzące się pod kątem mniejszym niż `kat` cieniują się jak jedna krzywizna."""
    import numpy as np
    o = w.czesc(nazwa); me = o.data; me.calc_loop_triangles()
    n = len(me.vertices); v = np.empty(3 * n, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    nl = len(me.loops); lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv); lf = np.repeat(np.arange(nl // 3), 3)
    p = v[lv].reshape(-1, 3, 3); fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); d = np.linalg.norm(fn, axis=1); ok = d > 1e-6; fn[ok] /= d[ok][:, None]
    k = np.round(v[lv] * 20).astype(np.int64); klucz = (k[:, 0] + 200000) * 4000003 * 4001 + (k[:, 1] + 200000) * 400009 + k[:, 2]
    kol = np.argsort(klucz, kind='stable'); kk = klucz[kol]; start = np.r_[0, np.nonzero(np.diff(kk))[0] + 1]; ile = np.diff(np.r_[start, nl]); wyn = fn[lf].copy(); prog = math.cos(math.radians(kat))
    for c in np.unique(ile):
        if c < 2 or c > 64: continue
        s = start[ile == c]; idx = kol[s[:, None] + np.arange(c)]; N = fn[lf[idx]]                      # grupy × c × 3
        W = np.einsum('gik,gjk->gij', N, N) > prog; R = np.einsum('gij,gjk->gik', W.astype(np.float32), N); wyn[idx.ravel()] = R.reshape(-1, 3)
    d = np.linalg.norm(wyn, axis=1); wyn[d < 1e-6] = (0, 0, 1); wyn /= np.maximum(d, 1e-6)[:, None]
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.normals_split_custom_set(wyn.tolist()); me.update()
    if rodzaj: o['rodzaj'] = rodzaj
    for a, b in cechy.items(): o[a] = b
    return o
