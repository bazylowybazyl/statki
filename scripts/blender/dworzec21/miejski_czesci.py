# CZĘŚCI DWORCA MIEJSKIEGO wspólne dla obu stylów: kolebka na żebrach, płyciny, pylony, schody, płyty z otworami, zieleń i lampy placu.
import numpy as np
from siatka import A, PI, Bufor
from barwy import *
from drobne import bufor
from sciana import gwiazda


def kulka(b, x, g, z, r, m, n=6, k=3):
    """Kula z trójkątami na biegunach: połowa ścian zwykłej `kula`."""
    t = np.linspace(-PI / 2, PI / 2, k + 1)[1:-1]; a = np.arange(n) * 2 * PI / n; d = np.stack([np.outer(np.cos(t), np.cos(a)), np.outer(np.cos(t), np.sin(a)), np.repeat(np.sin(t)[:, None], n, 1)], -1); c = A(x, g, z); P = np.concatenate([d, d[:, :1]], 1)
    for i in range(len(t) - 1): N = np.stack([P[i, :-1], P[i, 1:], P[i + 1, 1:], P[i + 1, :-1]], 1); b.kw(c + r * N, m, N)
    for q, v in ((P[0], -1.0), (P[-1], 1.0)):
        e = np.broadcast_to(A(0, 0, v), (n, 3)); T = np.stack([q[1:], q[:-1], e] if v < 0 else [q[:-1], q[1:], e], 1); b.tr(c + r * T, m, T)


def tylko_lico(b, x0, x1, z0, z1, g, luki, m, n=10, dol=None):
    """Ściana z otworami bez glifów (druga strona muru)."""
    b.sciana_z_lukami(x0, x1, z0, z1, g, g, luki, m, n=n, dol=dol); w = [i for i, p in enumerate(b.p) if len(p) and np.ptp(p[..., 1]) == 0]
    for i in range(len(b.p)):
        P = b.p[i]; pole = np.linalg.norm(np.cross(P[:, 2] - P[:, 0], P[:, 3] - P[:, 1]), axis=1) > 1e-6
        if not pole.all(): b.p[i], b.n[i], b.m[i] = P[pole], b.n[i][pole], b.m[i][pole]
    k = [i for i in range(len(b.p)) if len(b.p[i])]; b.p, b.n, b.m = [b.p[i] for i in k], [b.n[i] for i in k], [b.m[i] for i in k]


def obroc(b, f, x=0, g=0, z=0, kat=PI):
    """Wykonuje f na pustym buforze i wstawia go obróconego: kat π daje lico ku +g, ±π/2 lico ku ±x."""
    q = Bufor(); f(q); b.wstaw(q, [(x, g, z, kat)])


def przemaluj(b, zamiana):
    for i, m in enumerate(b.m):
        n = m.copy()
        for a, c in zamiana.items(): n[m == a] = c
        b.m[i] = n
    return b


def plaszcz(b, x0, x1, g0, g1, z, m, dol=False):
    q = [(x0, g0, z), (x1, g0, z), (x1, g1, z), (x0, g1, z)]; b.kw([q[::-1] if dol else q], m)


def lico(b, x0, x1, g, z0, z1, m): b.kw([[(x0, g, z0), (x1, g, z0), (x1, g, z1), (x0, g, z1)]], m)


def plyta(b, x0, x1, g0, g1, z, zd, m, md, dziury=(), mb=None, podzial=()):
    """Strop z prostokątnymi otworami: wierzch na z, spód na zd, ściany otworów."""
    X = np.unique([x0, x1, *podzial, *[v for d in dziury for v in d[:2] if x0 < v < x1]]); G = np.unique([g0, g1, *[v for d in dziury for v in d[2:4] if g0 < v < g1]]); K = []
    for i in range(len(X) - 1):
        for j in range(len(G) - 1):
            cx, cg = (X[i] + X[i + 1]) / 2, (G[j] + G[j + 1]) / 2
            if not any(d[0] < cx < d[1] and d[2] < cg < d[3] for d in dziury): K.append((X[i], X[i + 1], G[j], G[j + 1]))
    K = np.array(K); q = lambda h, r: np.stack([np.stack([K[:, a], K[:, c], 0 * K[:, 0] + h], 1) for a, c in r], 1)
    if m is not None: b.kw(q(z, [(0, 2), (1, 2), (1, 3), (0, 3)]), m)
    if md is not None: b.kw(q(zd, [(0, 3), (1, 3), (1, 2), (0, 2)]), md)
    for a, c, e, f, *_ in dziury:
        w = KAMIEN_J if mb is None else mb; b.kw([[(a, f, zd), (c, f, zd), (c, f, z), (a, f, z)], [(c, e, zd), (a, e, zd), (a, e, z), (c, e, z)], [(a, e, zd), (a, f, zd), (a, f, z), (a, e, z)], [(c, f, zd), (c, e, zd), (c, e, z), (c, f, z)]], w)


class Kolebka:
    """Sklepienie wzdłuż x: środek gs, pół rozpiętości r, wezgłowie zw, strzałka h."""
    def __init__(s, gs, r, zw, h): s.gs, s.r, s.zw, s.h = gs, r, zw, h

    def luk(s, t, e=0.0):
        n = np.stack([-np.cos(t) / s.r, np.sin(t) / s.h], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return np.stack([s.gs - s.r * np.cos(t), s.zw + s.h * np.sin(t)], -1) + n * e

    def zebro(s, b, x, szer, wys, wyst, m, n, spod=None, boki=True):
        """Dźwigar skrzynkowy; `spod` — materiał spodu (None: bez spodu, 'klin': boki schodzą się w ostrze, trzy ściany zamiast czterech)."""
        t = np.linspace(0, PI, n + 1); o, w, h = s.luk(t, wyst), s.luk(t, wyst - wys), szer / 2; q = lambda a, d: np.column_stack([np.full(len(a), x + d), a])
        w4 = [q(w, 0), q(o, -h), q(o, h), q(w, 0)] if spod == 'klin' else [q(w, -h), q(o, -h), q(o, h), q(w, h)] if boki else [q(o, -h), q(o, h)]; b.siec(np.stack(w4, 1)[::-1], m, True)
        if spod not in (None, 'klin'): b.siec(np.stack([q(w, h), q(w, -h)], 1)[::-1], spod)

    def szyba(s, b, x0, x1, n, m=SZYBA, e=0.0):
        p = s.luk(np.linspace(0, PI, n + 1), e); b.siec(np.stack([np.column_stack([np.full(n + 1, u), p]) for u in (x0, x1)], 1)[::-1], m, True)

    def platwie(s, b, x0, x1, ile, szer, wys, m):
        for q in np.linspace(0, PI, ile + 2)[1:-1]:
            a, c = s.luk(np.array([q]), wys * .4)[0], s.luk(np.array([q]), -wys * .6)[0]; d = (a - c) / np.linalg.norm(a - c); u = A(-d[1], d[0]) * szer / 2; b.profil([a - u, a + u, c + u, c - u], x0, x1, m, czapki=False)

    def grzbiet(s, b, x0, x1, szer, wys, detal=2):
        """Świetlik wentylacyjny w kalenicy: granatowy daszek na jasnym cokole, pod okapem linia światła."""
        c, z = s.gs, s.zw + s.h; w = szer / 2; b.profil([(c - w, z - .6), (c + w, z - .6), (c + w, z + wys * .3), (c + w * .82, z + wys * .3), (c + w * .82, z + wys * .72), (c + w * 1.25, z + wys * .72), (c + w * 1.25, z + wys * .86), (c, z + wys * 1.3), (c - w * 1.25, z + wys * .86), (c - w * 1.25, z + wys * .72), (c - w * .82, z + wys * .72), (c - w * .82, z + wys * .3), (c - w, z + wys * .3)][::1], x0, x1, KAMIEN_J if not detal else [KAMIEN_J, KAMIEN_J, KAMIEN_J, LAMPA, KAMIEN_J, MOSIADZ, GRANAT, GRANAT, MOSIADZ, KAMIEN_J, LAMPA, KAMIEN_J, KAMIEN_J])


def listwa_luku(b, cx, zs, r, h, g, prof, m, n=16, dol=None):
    """Obramienie łuku ze schodkowym przekrojem w jednym ciągu: prof [(odsunięcie od otworu, wysunięcie ku widzowi)…] od środka na zewnątrz."""
    t = np.linspace(0, PI, n + 1)
    def q(e, y): P = np.column_stack([cx - (r + e) * np.cos(t), np.full(n + 1, g - y), zs + (h + e) * np.sin(t)]); return P if dol is None else np.concatenate([[(cx - r - e, g - y, dol)], P, [(cx + r + e, g - y, dol)]])
    b.siec(np.stack([q(e, y) for e, y in prof], 1), m)


@bufor
def filar_holu(b, h, r=1.25, n=7):
    """Słup holu: trzon na niskiej stopie i mosiężny kielich pod belką."""
    b.toczenie((0, 0, 0), [(r * 1.45, 0), (r * 1.4, r * .7), (r, r * .75)], KAMIEN_J, n, gladko=False); b.toczenie((0, 0, 0), [(r, r * .75), (r * .88, h - r * 2.4)], KAMIEN, n); b.toczenie((0, 0, 0), [(r * .95, h - r * 2.4), (r * 1.6, h - r * .7)], MOSIADZ, n); b.pudlo(-r * 1.6, r * 1.6, -r * 1.6, r * 1.6, h - r * .7, h, KAMIEN_J, 'z+')


def plycina(b, x0, x1, g, z0, z1, zebra, k=1.0, lampy=False, rama=True):
    """Granatowa emalia z mosiężnymi żebrami w porcelanowej ramie; k — skala wypukłości (1 = 0,9 m)."""
    lico(b, x0, x1, g - .12 * k, z0, z1, GRANAT); x = np.linspace(x0, x1, zebra + 2)[1:-1]; w = (x1 - x0) / (zebra + 1) * .42; b.skrzynie(np.column_stack([x, 0 * x + g - .45 * k, 0 * x + z0]), (w, .9 * k, z1 - z0), MOSIADZ, 'z- g+')
    if rama:
        b.pudlo(x0 - .9 * k, x1 + .9 * k, g - 1.1 * k, g, z0 - 1.3 * k, z0, KAMIEN_J, 'g+'); b.pudlo(x0 - .9 * k, x1 + .9 * k, g - 1.1 * k, g, z1, z1 + 1.3 * k, KAMIEN_J, 'g+')
        for u in (x0 - .45 * k, x1 + .45 * k): b.pudlo(u - .45 * k, u + .45 * k, g - .9 * k, g, z0, z1, KAMIEN_J, 'g+ z- z+')
    if lampy:
        for u in (x0 - 1.9 * k, x1 + 1.9 * k): b.pudlo(u - .28 * k, u + .28 * k, g - .5 * k, g, z0 + 1, z1 - 1, LAMPA, 'g+')


def osmiokat(w, c, d=None): d = w if d is None else d; return [(-w + c, -d), (w - c, -d), (w, -d + c), (w, d - c), (w - c, d), (-w + c, d), (-w, d - c), (-w, -d + c)]


def opaska(b, o, z, h, d, m, md=None):
    """Gzyms dookoła wielokąta o (x, g) wokół (0, 0): wystaje o d."""
    o = np.array(o, float); r = np.abs(o).max(); e = o * (1 + d / r); b.slup([(o, z), (e, z + h * .4), (e, z + h), (o, z + h + .02)], [m if md is None else md, m, m], dol=False, gora=False)


def korona_schodkowa(b, pietra, detal=2, c=.28, sg=1.0):
    """Stopnie z granatu i mosiądzu [(pół boku, wysokość, materiał, żebra)…] od z = 0; → wysokość wierzchu."""
    z = 0.0
    for w, h, m, zebra in pietra:
        o = osmiokat(w, w * c, w * sg)
        if detal <= 1: b.slup([(o, z), (np.array(o) * 1.04, z + h), (np.array(o) * .7, z + h + .01)], [m, KAMIEN_J], dol=False, gora=False); z += h; continue
        b.slup([(o, z), (o, z + h * .86)], m, dol=False, gora=False); e = np.array(o) * (1 + .07); b.slup([(o, z + h * .86), (e, z + h * .91), (e, z + h), (np.array(o) * .9, z + h + .01)], [KAMIEN_J, KAMIEN_J, MOSIADZ], dol=False)
        if zebra and detal > 1.5:
            for s in range(4):
                q = Bufor(); u = w if s % 2 == 0 else w * sg; v = w * sg if s % 2 == 0 else w; x = np.linspace(-u + w * c, u - w * c, zebra); q.skrzynie(np.column_stack([x, 0 * x - v - w * .012, 0 * x + z]), (w * .05, w * .05, h * .86), MOSIADZ, 'z- z+ g+'); b.wstaw(q, [(0, 0, 0, s * PI / 2)])
        z += h
    return z


def latarnia_szczytu(b, z, r, h, n=12, x=0, g=0):
    """Świecąca latarnia z granatowym hełmem i mosiężną iglicą, h — do czubka iglicy."""
    b.toczenie((x, g, z), [(r * 1.3, 0), (r * 1.3, r * .3), (r * .95, r * .4)], KAMIEN_J, n, gladko=False); b.toczenie((x, g, z), [(r * .85, r * .4), (r * .85, r * 2.1)], LAMPA, n)
    k = np.arange(6) * PI / 3; b.skrzynie(np.column_stack([x + r * np.cos(k), g + r * np.sin(k), 0 * k + z + r * .35]), (r * .2, r * .2, r * 1.8), KAMIEN_J, 'z- z+')
    b.toczenie((x, g, z), [(r * 1.28, r * 2.1), (r * 1.28, r * 2.35), (r * 1.05, r * 2.45), (r * .8, r * 3.0), (r * .36, r * 3.5), (r * .12, r * 3.8), (r * .09, r * 4.6), (r * .2, r * 4.8), (r * .06, r * 5.0), (r * .02, h)], [KAMIEN_J, KAMIEN_J, GRANAT, GRANAT, GRANAT, MOSIADZ, MOSIADZ, MOSIADZ, MOSIADZ], n)


def stopnie(b, x0, x1, g0, g1, z0, z1, n, m=(KAMIEN_J, POSADZKA), boki=None):
    """Bieg schodów w głąb (+g) od (g0, z0) do (g1, z1); boki — materiał policzków."""
    u = np.linspace(0, 1, n + 1); p = [(g0, z0)]
    for j in range(n): p += [(g0 + (g1 - g0) * u[j], z0 + (z1 - z0) * u[j + 1]), (g0 + (g1 - g0) * u[j + 1], z0 + (z1 - z0) * u[j + 1])]
    b.profil(p, x0, x1, [m[j % 2] for j in range(len(p) - 1)], zamkniety=False)
    if boki is not None:
        d = 1.4
        for x, s in ((x0, -1), (x1, 1)):
            a, c = sorted((x, x + s * .7)); b.profil([(g0 - .6, z0), (g0 - .6, z0 + 1.0), (g1, z1 + 1.0), (g1, z1 - d), (g0 + d * (g1 - g0) / (z1 - z0), z0)], a, c, boki); b.profil([(g0 - .7, z0 + 1.0), (g0 - .7, z0 + 1.2), (g1, z1 + 1.2), (g1, z1 + 1.0)], a - .06, c + .06, MOSIADZ)


@bufor
def drzewo(b, i=0):
    """Drzewo placu o wysokości 1 (skaluje się w `wstaw`): pień i dwie albo trzy kule korony."""
    r = np.random.default_rng(i); b.toczenie((0, 0, 0), [(.030, 0), (.018, .5)], DREWNO, 3)
    for j in range(3): a = j * 2.3 + i; q = .13 * (j > 0); kulka(b, q * np.cos(a), q * np.sin(a), .52 + .15 * j, r.uniform(.21, .28) * (1 - .12 * j), (ZIELEN, ZIELEN_J)[(i + j) % 2], 6, 3)


@bufor
def drzewko(b, i=0): kulka(b, 0, 0, .60, .34, (ZIELEN, ZIELEN_J)[i % 2], 5, 2)


def zielen(b, P, z, h, ziarno=0, proste=False):
    """Drzewa w punktach (n, 2) o wysokościach wokół h."""
    r = np.random.default_rng(ziarno)
    for i in range(3):
        q = [(x, g, z, r.uniform(0, 6), h * r.uniform(.82, 1.18)) for j, (x, g) in enumerate(P) if j % 3 == i]
        if q: b.wstaw(drzewko(i) if proste else drzewo(i), q)


@bufor
def lampa_placu(b, h=8.0):
    """Lżejszy kandelabr: trzon, poprzeczka i dwie kule."""
    b.toczenie((0, 0, 0), [(.55, 0), (.5, .7), (.2, 1.0), (.13, h)], [KAMIEN_J, MOSIADZ, MOSIADZ], 5); b.prety(A(-1.3, 0, h * .93), A(1.3, 0, h * .93), .16, .2, MOSIADZ)
    for s in (-1, 1): kulka(b, s * 1.3, 0, h * .93 + .55, .55, LAMPA)
    kulka(b, 0, 0, h + .5, .62, LAMPA)


@bufor
def skrzynia_zieleni(b, l=9.0, d=2.4):
    b.pudlo(-l / 2, l / 2, -d / 2, d / 2, 0, .75, KAMIEN_J, 'z- z+'); b.pudlo(-l / 2 + .25, l / 2 - .25, -d / 2 + .25, d / 2 - .25, .5, 1.25, ZIELEN, 'z-', faza=.3); b.pudlo(-l / 2 - .1, l / 2 + .1, -d / 2 - .5, -d / 2, .38, .5, DREWNO)


def poreczka(b, a, c, m=MOSIADZ, co=5.0, szklo=GALERIA):
    """Balustrada 1,1 m: szyba, słupki, poręcz."""
    b.balustrada(a, c, m, m, 1.1, co, .09, szklo)


def bieg_ruchomy(b, x0, x1, g, z0, z1, biegi=2, szer=2.3, n=14):
    """Schody ruchome wzdłuż x w lżejszej wersji: taśmy ze stopniami, szklane burty, światło w poręczy, porcelanowy kadłub."""
    s = np.sign(x1 - x0); bok = (np.arange(biegi + 1) - biegi / 2) * szer; xx, zz = np.linspace(x0, x1, n + 1), np.linspace(z0, z1, n + 1); P = []
    for j in range(n): P += [(xx[j], zz[j]), (xx[j + 1], zz[j] + .02)]
    P = np.array(P + [(xx[-1], zz[-1])]); dol = lambda dg, dz: [A(x0 - s * 2.5, g + dg, z0 + dz), A(x0, g + dg, z0 + dz), A(x1, g + dg, z1 + dz), A(x1 + s * 2.5, g + dg, z1 + dz)]
    for i in range(biegi):
        q0, q1 = g + bok[i] + .3, g + bok[i + 1] - .3; b.siec(np.stack([np.column_stack([P[:, 0], 0 * P[:, 0] + q, P[:, 1] + .1]) for q in ((q0, q1) if s > 0 else (q1, q0))], 1), np.where(np.arange(2 * n) % 2, STAL, GRAFIT)[:, None])
    for q in bok: b.lamana(dol(q, .45), .3, 1.1, STAL); b.lamana(dol(q, 1.08), .26, .16, LAMPA)
    b.lamana(dol(0, -.75), szer * biegi + .5, 1.1, KAMIEN_J)


def rabata(b, x0, x1, g0, g1, z, detal=2):
    """Trawnik w porcelanowym obrzeżu z niskim żywopłotem."""
    b.pudlo(x0, x1, g0, g1, z, z + .45, KAMIEN_J, 'z- z+'); f = .5; P = [(x0, g0, x1, g0 + f), (x0, g1 - f, x1, g1), (x0, g0 + f, x0 + f, g1 - f), (x1 - f, g0 + f, x1, g1 - f)]
    if detal > 1.5:
        for a, c, d, e in P: plaszcz(b, a, d, c, e, z + .45, KAMIEN_J)
    plaszcz(b, x0 + f, x1 - f, g0 + f, g1 - f, z + .42, ZIELEN_J)
    if detal > 1.5: b.pudlo(x0 + 1.2, x1 - 1.2, g0 + 1.2, g0 + 2.2, z + .4, z + 1.2, ZIELEN, 'z-'); b.pudlo(x0 + 1.2, x1 - 1.2, g1 - 2.2, g1 - 1.2, z + .4, z + 1.2, ZIELEN, 'z-')


def lustro_wody(b, x, g, z, r, n=28, m=WODA):
    """Okrągły basen z porcelanową cembrowiną."""
    b.toczenie((x, g, z), [(r + .9, 0), (r + .9, .55), (r + 1.0, .6), (r + 1.0, .75), (r, .75), (r, .4), (0, .4)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, m], n, gladko=False)
