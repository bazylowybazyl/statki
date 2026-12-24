# GRZBIET — narzędzia: paleta, żebra i sklepienia, elewacje z piętrami 3,5 m, szyby, korony drzew. Wszystko trafia do bufora
# `siatki` (gładkie łuki, ostre krawędzie), a `siatki.czesc` zamyka go razem z buforem wspólnego warsztatu.
# Metry, układ przęsła (+X lot, +Y kosmos, +Z góra od osi lotu). Pochodzi z koncepcji „Grzbiet” (narz.py), przepisane na wspólne szyny.
import math
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
import warsztat as w
import siatki as R
import zielen as Z
from siatki import K, V3

pi, sin, cos = math.pi, math.sin, math.cos
X0, X1 = -946.0, 946.0
PIETRO = 3.5                                         # wysokość piętra w rysunku fasady (`w.glazing`, okno 4,5 × 3,5 m); poziomy budynków to jego wielokrotności

# ── Barwy (liniowe) i kody powierzchni ──
porcelana, kosc, satyna, mosiadz = w.porcelain, w.bone, w.champagne, w.brass
stal, tytan, grafit, guma, blacha = w.steel, w.titan, w.graphite, w.void, w.vent
szyby, cieple, listwa, oprawa, zolty, godlo = w.glazing, w.soft, w.strip, w.polar, w.signal, w.enamel
perla = w.nowy_kolor('Grzbiet • perła', (.60, .60, .575))                     # chłodniejsza, jaśniejsza powłoka od słońca
popiel = w.nowy_kolor('Grzbiet • popiel', (.30, .315, .315))                  # wręgi i spody: nie zlewają się w pędzie w biały dywan
lupek = w.nowy_kolor('Grzbiet • łupek', (.105, .125, .142), .06)              # chodniki i pokłady
bruk = w.nowy_kolor('Grzbiet • bruk', (.235, .225, .20), .06)
miedz = w.nowy_kolor('Grzbiet • zasobnik', (.40, .185, .075), .17)
woda = w.nowy_kolor('Grzbiet • woda', (.012, .10, .13))
ziemia = w.nowy_kolor('Grzbiet • ziemia', (.040, .075, .026))
trawa = w.nowy_kolor('Grzbiet • trawa', (.085, .165, .045))
polmrok = w.nowy_kolor('Grzbiet • listwa przygaszona', (.42, .205, .062), .81)
czerwone = w.nowy_kolor('Grzbiet • światło masztu', (1.0, .045, .015), .81)
LISCIE = np.array(((.036, .098, .030), (.066, .150, .038), (.112, .215, .050), (.185, .285, .066)))
KWIATY = np.array(((.42, .235, .255), (.36, .27, .07), (.40, .38, .30)))


# ── Bufor ──
def dodaj(v, f, m, kat=30.0):
    """Wierzchołki, wielokąty wypukłe i materiał (jeden albo lista na ściany)."""
    q, c = [], []; lista = isinstance(m, list); jeden = None if lista else K(m)
    for i, s in enumerate(f):
        k = K(m[i]) if lista else jeden
        for j in range(1, len(s) - 1, 2): q.append((s[0], s[j], s[j + 1], s[j + 2] if j + 2 < len(s) else -1)); c.append(k)
    if q: R.dodaj(np.asarray(v, float), q, c, None, kat)


def czw(Q, m, kat=1.0):
    """Wiele osobnych czworokątów Q[n, 4, 3]; `m` — materiał albo tablica barw (n, 4)."""
    Q = np.asarray(Q, float).reshape(-1, 4, 3)
    if len(Q): R.dodaj(Q.reshape(-1, 3), np.arange(4 * len(Q)).reshape(-1, 4), m if isinstance(m, np.ndarray) else K(m), None, kat)


class zmien:
    """Wszystko, co dodano w bloku `with`, przepuszczone przez funkcję P[n, 3] → P[n, 3]."""
    def __init__(self, f): self.f = f
    def __enter__(self): R.z_warsztatu(); self.a = len(R.B.v)
    def __exit__(self, *_):
        R.z_warsztatu()
        for i in range(self.a, len(R.B.v)): R.B.v[i] = np.asarray(self.f(R.B.v[i]), float)


def obrot_z(x, y, z=0.0, kat=0.0, sk=1.0):
    c, s = cos(kat) * sk, sin(kat) * sk; M = np.array(((c, s, 0), (-s, c, 0), (0, 0, sk))); t = V3(x, y, z); return zmien(lambda P: P @ M + t)


def ile(): return R.trojkaty()


# ── Bryły ──
_SC = dict(d=(3, 2, 1, 0), g=(4, 5, 6, 7), o=(0, 1, 5, 4), p=(1, 2, 6, 5), k=(2, 3, 7, 6), t=(3, 0, 4, 7))
def pudla(lista, m, bez=''):
    """Prostopadłościany (x0, x1, y0, y1, z0, z1). `bez`: litery pominiętych ścian: d dół, g góra, p przód (+X), t tył (−X), k kosmos (+Y), o od planety (−Y)."""
    a = np.asarray(lista, float).reshape(-1, 6); n = len(a)
    if not n: return
    v = np.stack([np.stack([a[:, i], a[:, 2 + j], a[:, 4 + k]], 1) for k in (0, 1) for i, j in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
    f = np.array([q for s, q in _SC.items() if s not in bez]); f = (f[None] + 8 * np.arange(n)[:, None, None]).reshape(-1, 4)
    R.dodaj(v.reshape(-1, 3), f, K(m) if not isinstance(m, np.ndarray) else np.repeat(m, len(f) // n, 0), None, 30)


def pudlo(x0, x1, y0, y1, z0, z1, m, bez=''): pudla([(x0, x1, y0, y1, z0, z1)], m, bez)
def kwad(a, b, c, d, m): czw([(a, b, c, d)], m)
def rura(p, r, m, n=6, konce=False): R.rura(p, r, m, n, (konce, konce))


def _na_zewnatrz(v, f):
    """Odwraca ściany bryły, której objętość wychodzi ujemna. v (n, 3), f (m, 4; trójkąt ma −1 na końcu)."""
    q = np.where(f >= 0, f, f[:, :1]); c = v.mean(0); a, b, d, e = (v[q[:, i]] - c for i in range(4))
    if (a * np.cross(b, d)).sum() + (a * np.cross(d, e)).sum() > 0: return f
    return np.where(f[:, 3:] >= 0, f[:, ::-1], f[:, [2, 1, 0, 3]])


def zebra(punkty, xs, szer, gr, m, spod=False, faza=False, kat=30.0, konce=False):
    """To samo żebro w płaszczyźnie poprzecznej w wielu miejscach `xs`: łamana (y, z), szerokość wzdłuż X, grubość na lewo od biegu
    (na zewnątrz łuku rysowanego od planety do kosmosu). Bryła jest zamknięta także od środka, bo widać ją przez szybę:
    `spod` — skrzynka, `faza` — trapez, bez obu — ostry trójkąt (cienkie mosiężne żebra, najmniej trójkątów).
    Trapez i trójkąt wchodzą pod łamaną, na której leży szyba: rama i szkło nigdy nie dzielą jednej płaszczyzny."""
    p = np.asarray(punkty, float); n = len(p); t = np.gradient(p, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); no = np.stack([-t[:, 1], t[:, 0]], 1)
    g = np.broadcast_to(np.asarray(gr, float), (n,)); s = np.broadcast_to(np.asarray(szer, float), (n,)); w0 = 0.0 if spod else np.minimum(1.6, g * .45); p, g = p - no * np.reshape(w0, (-1, 1)), g + w0; xs = np.atleast_1d(np.asarray(xs, float))
    pr = ((-.5, 0), (-.5, 1), (.5, 1), (.5, 0)) if spod else ((-.5, 0), (-.31, 1), (.31, 1), (.5, 0)) if faza else ((-.5, 0), (0, 1), (.5, 0)); k = len(pr)
    v = np.stack([np.concatenate([(s * a)[:, None], p + no * (g * b)[:, None]], 1) for a, b in pr], 1).reshape(-1, 3)      # (n · k, 3), X względne
    i, j = np.meshgrid(np.arange(n - 1), np.arange(k), indexing='ij'); i, j = i.ravel(), j.ravel(); jj = (j + 1) % k; f = np.stack([i * k + j, i * k + jj, (i + 1) * k + jj, (i + 1) * k + j], 1)
    if konce: o = k * n - k; f = np.concatenate([f, np.array([(3, 2, 1, 0), (o, o + 1, o + 2, o + 3)] if k == 4 else [(2, 1, 0, -1), (o, o + 1, o + 2, -1)])])
    if len(f): f = _na_zewnatrz(v, f)
    V = np.repeat(v[None], len(xs), 0); V[:, :, 0] += xs[:, None]
    F = np.where(f[None] >= 0, f[None] + n * k * np.arange(len(xs))[:, None, None], -1).reshape(-1, 4); R.dodaj(V.reshape(-1, 3), F, K(m), None, kat)


def szprosy(punkty, xs, szer, gr, m, spod=False):
    """Cienkie żebra między głównymi: samo lico, tuż nad szybą. `spod` — też od środka: True — całe, 'dalej' — tylko połowa od kosmosu, gdy na drugą z toru nie widać od spodu."""
    p = odsun_yz(punkty, gr); xs = np.asarray(xs, float); Q = [[(x - szer / 2, *a), (x + szer / 2, *a), (x + szer / 2, *b), (x - szer / 2, *b)] for x in xs for a, b in zip(p, p[1:])]; czw(Q + ([q[::-1] for q in Q if spod is True or q[3][2] < q[0][2] - .5] if spod else []), m, 30.0)


def odsun_yz(p, d):
    p = np.asarray(p, float); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); return p + np.stack([-t[:, 1], t[:, 0]], 1) * d


def szyby_luku(p, xs, sr=None, m=None):
    """Szyby sklepienia: łuk `p` [(y, z), …] cięty na żebrach w `xs`; normalna od punktu `sr` (y, z) w głębi."""
    p = np.asarray(p, float); xs = np.asarray(xs, float); c = p.mean(0) if sr is None else np.asarray(sr, float); Q = []
    for (y0, z0), (y1, z1) in zip(p, p[1:]):
        od = ((y0 + y1) / 2 - c[0]) * -(z1 - z0) + ((z0 + z1) / 2 - c[1]) * (y1 - y0) > 0      # normalna „na lewo od biegu” patrzy na zewnątrz
        for a, b in zip(xs, xs[1:]): q = [(a, y0, z0), (b, y0, z0), (b, y1, z1), (a, y1, z1)]; Q.append(q if od else q[::-1])
    czw(Q, m or w.szyba)


def szyba(p, od=(0, 0, 1)): R.tafla(p, w.szyba, od)


def ciag(p, m, x0=X0, x1=X1, konce=False, kat=30.0):
    """Przekrój (y, z) wyciągnięty wzdłuż X; `m` — materiał albo lista na krawędzie i → i + 1 (None = krawędzi nie ma, słownik = arkusze)."""
    R.wyciag(np.asarray(p, float), m if isinstance(m, list) else [m] * len(p), x0, x1, True, kat, konce)


def arkusze(m, n, ziarno, ton=.055, spoina=2.0): return R.panele(m, n, ton, spoina, grafit, ziarno)


def toczenie(srodek, os, prof, m, n=24, kat=40.0):
    """Bryła obrotowa o ścianach na zewnątrz: prof = [(wzdłuż osi, promień, materiał do następnego)], od początku osi do końca."""
    o = np.asarray(os, float); o /= np.linalg.norm(o); b = V3(0, 0, 1) if abs(o[2]) < .9 else V3(1, 0, 0); u = b - (b @ o) * o; u /= np.linalg.norm(u); v = np.cross(o, u)
    a = np.arange(n) * 2 * pi / n; k = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v; s = np.asarray(srodek, float); kol = [K(q[2] if len(q) > 2 and q[2] is not None else m) for q in prof]
    R.siec(np.array([s + o * q[0] + k * q[1] for q in prof]), lambda i, j: kol[i], zv=True, kat=kat, odwroc=True)


def obrotowa(x, y, warstwy, n=24, kat=34.0):
    """Bryła obrotowa wokół pionu: warstwy (z, promień, materiał do następnej), od dołu do góry. Szkło fasady dostaje płaskie ściany."""
    for a, b in zip(warstwy, warstwy[1:]):
        if a[2] == szyby: toczenie((x, y, 0), (0, 0, 1), [a, b], szyby, n, 1.0)
    kaw = [[]]
    for q in warstwy:
        kaw[-1].append(q)
        if q[2] == szyby or q[2] is None: kaw.append([])
    for q, nast in zip(kaw, kaw[1:] + [[]]):
        if len(q) > 1: toczenie((x, y, 0), (0, 0, 1), q, porcelana, n, kat)


def walec(x, y, z0, z1, r, m, n=12, r1=None, gora=None, dol=False): r1 = r if r1 is None else r1; obrotowa(x, y, [(z0, 0.0, m)] * dol + [(z0, r, m), (z1, r1, gora or m), (z1, 0.0, None)], n)      # `dol` — denko, gdy czapa jest szersza od trzonu i widać ją od spodu


def tarcza(obrys, dziury, x0, x1, m_lico, m_brzeg):
    """Płyta w płaszczyźnie poprzecznej z otworami: obrys i otwory jako listy (y, z)."""
    pt = [np.asarray(q, float) for q in (obrys, *dziury)]
    pole = lambda q: (q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]).sum()
    pt = [q if (pole(q) > 0) == (i == 0) else q[::-1] for i, q in enumerate(pt)]; W = np.concatenate(pt)
    t = np.array(tessellate_polygon([[Vector((0, *q)) for q in p] for p in pt])); a, b, c = (W[t[:, i]] for i in range(3)); zn = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    t = np.where((zn > 0)[:, None], t, t[:, ::-1]); brak = np.full((len(t), 1), -1)
    for x, q in ((x1, t), (x0, t[:, ::-1])): R.dodaj(np.concatenate([np.full((len(W), 1), x), W], 1), np.concatenate([q, brak], 1), K(m_lico), None, 5)
    for p in pt:
        n = len(p); v = np.concatenate([np.concatenate([np.full((n, 1), x), p], 1) for x in (x0, x1)]); i = np.arange(n); j = (i + 1) % n; R.dodaj(v, np.stack([i, i + n, j + n, j], 1)[:, ::-1], K(m_brzeg), None, 30)


def wstega(p, x0, x1, gr, m, zamk=False, kat=30.0):
    """Pas blachy wzdłuż łamanej (y, z), od x0 do x1, grubość na lewo od biegu: kołnierz wręgi, ościeże otworu."""
    p = np.asarray(p, float); p = np.concatenate([p, p[:1]]) if zamk else p
    zebra(p, [(x0 + x1) / 2], abs(x1 - x0), gr, m, True, False, kat, not zamk)


def elipsa(y, z, ry, rz, n=24, kat=0.0):
    a = np.linspace(0, 2 * pi, n, endpoint=False); u, v = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .86 * ry, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .86 * rz; return np.stack([y + u * cos(kat) - v * sin(kat), z + u * sin(kat) + v * cos(kat)], 1)


def denko(p, m, kierunek):
    """Zamknięcie obrysu 3D wachlarzem, licem w stronę `kierunek`."""
    p = np.asarray(p, float); n = np.cross(p - p.mean(0), np.roll(p, -1, 0) - p.mean(0)).sum(0); R.wachlarz(p, K(m), n @ np.asarray(kierunek, float) < 0)


def ostroluk(cy, z, r, h, n=12, wykl=1.25):
    """Łuk sklepienia od strony planety do kosmosu: punkty (y, z)."""
    a = pi * (1 - np.arange(n + 1) / n); c = np.cos(a); return np.stack([cy + r * np.sign(c) * np.abs(c) ** wykl, z + h * np.sin(a)], 1)


# ── Elewacje: plan to łamana (x, y), strona zewnętrzna na prawo od biegu (dla planu zamkniętego: przeciwnie do zegara) ──
def odsun(p, d, zamk=False):
    p = np.asarray(p, float); e = np.roll(p, -1, 0) - p; e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9); nn = np.stack([e[:, 1], -e[:, 0]], 1); a, b = np.roll(nn, 1, 0), nn.copy()
    if not zamk: a[0] = b[0]; b[-1] = a[-1]
    s = a + b; s /= np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-9); return p + s * (d / np.maximum((s * b).sum(1), .45))[:, None]


def tasma(p, z0, q, z1, m, zamk=False, kat=30.0):
    """Pas ścian między łamaną p na wysokości z0 i q na z1."""
    p, q = np.asarray(p, float), np.asarray(q, float); n = len(p); v = np.concatenate([np.column_stack([p, np.broadcast_to(z0, n)]), np.column_stack([q, np.broadcast_to(z1, n)])]); i = np.arange(n if zamk else n - 1); j = (i + 1) % n
    R.dodaj(v, np.stack([i, j, j + n, i + n], 1), K(m), None, kat)


def fasada(plan, z0, z1, zamk=False, m=None): tasma(plan, z0, plan, z1, m or szyby, zamk, 1.0)


def gzyms(plan, z, wy, gr, m, zamk=False, spod=True, gora=None):
    """Płyta wysunięta przed ścianę: czoło, wierzch i spód."""
    q = odsun(plan, wy, zamk); tasma(q, z, q, z + gr, m, zamk)
    tasma(q, z + gr, plan, z + gr, gora or m, zamk)
    if spod: tasma(plan, z, q, z, m, zamk)


def _wzdluz(plan, krok, zamk):
    """Punkty co ok. `krok` metrów na krawędziach planu: (x, y, ux, uy)."""
    p = np.asarray(plan, float); wyn = []
    for a, b in zip(p, np.roll(p, -1, 0) if zamk else p[1:]):
        L = np.linalg.norm(b - a); n = int(L / krok + .35)
        for j in range(n): u = (b - a) / L; wyn.append((*(a + u * L * (j + .5) / n), *u))
    return np.array(wyn).reshape(-1, 4)


def pilastry(plan, z0, z1, krok, szer, wy, m, zamk=False, co=None, dol=False):
    """Pionowe żebra na ścianie: trzy lica, od z0 do z1; `dol` — także spód, gdy budynek ogląda się od dołu."""
    P = _wzdluz(plan, krok, zamk)
    if co is not None: P = P[[i for i in range(len(P)) if co(i)]]
    Q = []
    for x, y, ux, uy in P:
        nx, ny = uy * wy, -ux * wy; a, b = (x - ux * szer / 2, y - uy * szer / 2), (x + ux * szer / 2, y + uy * szer / 2); c, d = (b[0] + nx, b[1] + ny), (a[0] + nx, a[1] + ny)
        for p, q in ((a, d), (d, c), (c, b)): Q.append([(*p, z0), (*q, z0), (*q, z1), (*p, z1)])
        if dol: Q.append([(*p, z0) for p in (a, b, c, d)])
    czw(Q, m)


def balkony(plan, z0, z1, rng, udzial, szer=11.0, wy=2.6, krok=14.0, m=porcelana, zamk=False, z_dolu=640.0):
    """Piony balkonów co piętro 3,5 m: cienkie płyty, które pokazują prawdziwą skalę ściany. Płyta jest jedna: do wysokości `z_dolu` (oko kamery
    gry) widać jej wierzch, wyżej spód."""
    P = _wzdluz(plan, krok, zamk); P = P[rng.random(len(P)) < udzial]; Q = []; zs = np.arange(z0 + PIETRO, z1 - .5, PIETRO)
    for x, y, ux, uy in P:
        nx, ny = uy * wy, -ux * wy; a, b = (x - ux * szer / 2, y - uy * szer / 2), (x + ux * szer / 2, y + uy * szer / 2); c, d = (b[0] + nx, b[1] + ny), (a[0] + nx, a[1] + ny)
        for z in zs: Q.append([(*d, z), (*c, z), (*c, z + 1.25), (*d, z + 1.25)]); Q.append([(*d, z + .1), (*a, z + .1), (*b, z + .1), (*c, z + .1)][::-1 if z < z_dolu else 1])
    czw(Q, m)


def _ccw(p): p = np.asarray(p, float); return p if (p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]).sum() > 0 else p[::-1]


def plyta(plan, z, m, dol=False):
    """Pozioma płaszczyzna z dowolnego obrysu (x, y)."""
    p = _ccw(plan); t = np.array(tessellate_polygon([[Vector((*q, 0)) for q in p]])); a, b, c = (p[t[:, i]] for i in range(3)); zn = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    t = np.where(((zn > 0) != dol)[:, None], t, t[:, ::-1]); R.dodaj(np.column_stack([p, np.full(len(p), z)]), np.column_stack([t, np.full(len(t), -1)]), K(m), None, 5)


def bryla(plan, z0, z1, boki, gora=None, dol=None, kat=30.0):
    """Graniastosłup pionowy z planu (x, y)."""
    p = _ccw(plan); tasma(p, z0, p, z1, boki, True, 1.0 if boki == szyby else kat)
    if gora is not None: plyta(p, z1, gora)
    if dol is not None: plyta(p, z0, dol, True)


def dom(plan, z0, pieter, rng, dach=lupek, gz=10, wy=3.0, balk=.12, pil=0, m=porcelana):
    """Budynek o piętrach 3,5 m: szklana fasada, gzyms co `gz` pięter, parapet dachu. → wysokość dachu."""
    p = _ccw(plan); z1 = z0 + pieter * PIETRO; fasada(p, z0, z1, True)
    for k in range(gz, pieter, gz): gzyms(p, z0 + k * PIETRO - 1.5, wy, 1.8, m, True)
    gzyms(p, z1 - 1, wy + 1, 4.0, m, True, True); plyta(odsun(p, -.5, True), z1 + 1.4, dach); tasma(p[::-1], z1 + 1.4, p[::-1], z1 + 3, m, True)      # parapet ma też stronę od dachu
    if pil: pilastry(p, z0, z1, pil, 2.4, wy * .8, m, True)
    if balk: balkony(p, z0, z1, rng, balk, zamk=True)
    return z1 + 1.4


# ── Drobiazgi na skalę człowieka ──
def dachy(x0, x1, y0, y1, z, rng, n):
    """Urządzenia na dachu: centrale, wentylatory, świetliki. Każde inne, żadne w rastrze."""
    for i in range(n):
        x, y, a, b, h = rng.uniform(x0, x1), rng.uniform(y0, y1), rng.uniform(7, 20), rng.uniform(5, 13), rng.uniform(3, 9)
        if i % 3 == 0: walec(x, y, z, z + h, b * .55, (stal, satyna)[i // 3 % 2], 8, gora=blacha)
        else: pudlo(x - a / 2, x + a / 2, y - b / 2, y + b / 2, z, z + h, (perla, stal, blacha, satyna)[i % 4], 'd')


def kioski(x0, x1, y0, y1, z, rng, n):
    """Pawilony i latarnie: ciepłe punkty wielkości domu."""
    P = np.column_stack([rng.uniform(x0, x1, n), rng.uniform(y0, y1, n)]); pudla([(x - 3, x + 3, y - 2.5, y + 2.5, z, z + 3.4) for x, y in P], cieple, 'd'); pudla([(x - 4, x + 4, y - 3.4, y + 3.4, z + 3.4, z + 4.3) for x, y in P], perla, 'd')


def porecz(p, z, m=satyna, h=1.2):
    """Balustrada: pas na wysokości ręki, widoczny z obu stron."""
    p = np.asarray(p, float); tasma(p, z + h * .35, p, z + h, m, False, 1.0); tasma(p[::-1], z + h * .35, p[::-1], z + h, m, False, 1.0)


# ── Zieleń: okrągłe korony z ciemnym spodem i jasnym czubkiem; normalne z elipsoidy, więc kilkanaście trójkątów daje gładką bryłę ──
def odcienie(x, y, rng, kwiaty=.03):
    """Barwy koron: płaty odcieni zmieniają się łagodnie w terenie, a sąsiednie drzewa różnią się trochę."""
    x, y = np.asarray(x, float), np.asarray(y, float); t = np.clip(.5 + .26 * np.sin(x * .0151 + 1.7 * np.sin(y * .011)) + .20 * np.sin(y * .023 - x * .0063) + rng.normal(0, .13, len(x)), 0, .999) * 3; i = t.astype(int); q = (t - i)[:, None]
    c = LISCIE[i] * (1 - q) + LISCIE[np.minimum(i + 1, 3)] * q; k = rng.random(len(x)) < kwiaty; c[k] = KWIATY[rng.integers(0, len(KWIATY), int(k.sum()))]
    return c * rng.uniform(.80, 1.24, (len(x), 1)) * rng.uniform(.93, 1.07, (len(x), 3))


KORONY = {                                           # (boki, pierścienie (wysokość, promień, jasność), jasność czubka, wysokość środka normalnych)
    'gesta': (4, ((.20, 1.0, .34), (.74, .70, .94)), 1.16, .36),              # w zwartym gaju: skręcone pierścienie, z góry ośmiokąt, 12 trójkątów
    'pelna': (6, ((.08, .56, .28), (.42, 1.0, .66), (.80, .66, 1.0)), 1.18, .42),       # drzewo widoczne z boku: 30
    'iglasta': (6, ((.05, .92, .26), (.46, .44, .56), (.43, .70, .42), (.74, .26, .92)), 1.10, .10)}      # świerk z dwóch pięter: 42


def drzewa(x, y, z, r, h, rng, typ='gesta', barwy=None, kwiaty=.03, mix=None, podszyt=.6):
    """Drzewa w punktach (x, y, z — podstawa), promień i wysokość. Tu powstaje bryła zastępcza z barwą w wierzchołkach, a prawdziwe
    drzewo gry stawia `zielen.drzewa` z mieszanki `mix` (domyślnie park, dla świerków iglaste)."""
    x, y, z, r, h = (np.atleast_1d(np.asarray(q, float)) for q in np.broadcast_arrays(x, y, z, r, h)); N = len(x)
    if not N: return
    miejsca = (x, y, z, r, h)
    if typ != 'iglasta': hk = np.minimum(h, 1.95 * r); z = z + np.minimum(h - hk, 7.0); h = hk      # korona nie wyciąga się w pąk: wyższe drzewo stoi na pniu, którego z tej odległości nie widać
    n, pier, czub, sr = KORONY[typ]; c = odcienie(x, y, rng, kwiaty) if barwy is None else np.broadcast_to(np.asarray(barwy, float), (N, 3)); k = len(pier); V, C = [], []; Z.drzewa(*miejsca, mix or ('iglaste' if typ == 'iglasta' else 'park'), c, podszyt)
    a0 = rng.uniform(0, 2 * pi, N)
    for q, (hz, pr, jas) in enumerate(pier):
        for i in range(n):
            a = a0 + (i + .5 * q) * 2 * pi / n; rr = r * pr * rng.uniform(.78, 1.20, N); V.append(np.stack([x + rr * np.cos(a), y + rr * np.sin(a), z + h * (hz + rng.uniform(-.05, .05, N) * (q > 0))], 1)); C.append(c * (jas * rng.uniform(.62, 1.36, N))[:, None])
    V.append(np.stack([x + r * rng.uniform(-.14, .14, N), y + r * rng.uniform(-.14, .14, N), z + h], 1)); C.append(c * (czub * rng.uniform(.72, 1.22, N))[:, None]); V, C = np.stack(V, 1), np.stack(C, 1); m = n * k + 1      # (N, m, 3)
    o = V - np.stack([x, y, z + h * sr], 1)[:, None]; no = o / np.stack([r, r, h * .5], 1)[:, None] ** (1.0 if typ != 'iglasta' else .7); no += rng.normal(0, .27, no.shape); no[:, :, 2] += .10; no /= np.maximum(np.linalg.norm(no, axis=2, keepdims=True), 1e-9)
    f = [(q * n + i, q * n + (i + 1) % n, (q + 1) * n + (i + 1) % n, (q + 1) * n + i) for q in range(k - 1) for i in range(n)] + [((k - 1) * n + i, (k - 1) * n + (i + 1) % n, m - 1, -1) for i in range(n)]
    f = np.array(f); ff = np.where(f >= 0, f, f[:, :1]); F = np.where(f[None] >= 0, f[None] + m * np.arange(N)[:, None, None], -1).reshape(-1, 4)
    plamy = rng.uniform(.92, 1.08, (len(F), 1, 1))                           # kępy liści: każda ściana odrobinę innej jasności
    R.dodaj(V.reshape(-1, 3), F, np.concatenate([C[:, ff].reshape(-1, 4, 3) * plamy, np.full((len(F), 4, 1), Z.KOD_BRYLY)], 2), no[:, ff].reshape(-1, 4, 3))


def gaj(x0, x1, y0, y1, z, rng, krok=18.0, wys=(12, 24), dno=None, maska=None, kwiaty=.03, typ='gesta', grunt=ziemia, gestosc=1.0, rzedy=None, mix=None, podszyt=.6):
    """Zwarte korony w siatce plastra z rozrzutem, pod nimi ciemny grunt."""
    ny = rzedy or max(1, round((y1 - y0) / (krok * .88))); nx = max(1, round((x1 - x0) / krok)); i, j = np.meshgrid(np.arange(nx), np.arange(ny), indexing='ij'); i, j = i.ravel(), j.ravel(); dx, dy = (x1 - x0) / nx, (y1 - y0) / ny
    x = x0 + dx * (i + .5 + (.25 if ny > 1 else 0) * (j % 2 * 2 - 1)) + rng.uniform(-.26, .26, len(i)) * dx; y = y0 + dy * (j + .5) + rng.uniform(-.24, .24, len(i)) * dy
    x = np.clip(x, x0 + krok * .3, x1 - krok * .3); ok = rng.random(len(x)) < gestosc
    if maska is not None: ok &= maska(x, y)
    x, y = x[ok], y[ok]; r = krok * .63 * rng.uniform(.80, 1.18, len(x)); h = rng.uniform(*wys, len(x))
    if grunt is not None and dno is None: kwad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), grunt)
    drzewa(x, y, z - 1.0 + (dno(x, y) if dno is not None else 0.0), r, h, rng, typ, None, kwiaty, mix, podszyt)


def szpaler(x0, x1, y, z, rng, krok=26.0, r=(8, 12), h=(16, 26), udzial=1.0, kwiaty=.06, typ='gesta', mix='aleja', podszyt=.6):
    x = np.arange(x0 + krok / 2, x1, krok); x = x[rng.random(len(x)) < udzial]; x = x + rng.uniform(-3, 3, len(x)); drzewa(x, y + rng.uniform(-2, 2, len(x)), z - .5, rng.uniform(*r, len(x)), rng.uniform(*h, len(x)), rng, typ, None, kwiaty, mix, podszyt)
