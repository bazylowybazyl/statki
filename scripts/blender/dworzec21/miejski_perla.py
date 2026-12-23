# DWORZEC MIEJSKI w stylu miasta rozrywki: te same tory, perony, hol i mury co w `miejski.py`, inna powłoka. Jeden gest: wielka muszla
# otwarta na aleję, z perłą-zegarem w zawiasie, od niej w obie strony mniejsze muszle zachodzące na siebie jak łuski. Nad koleją alejową
# faluje biały okap z liściastymi świetlikami. Zamiast wieży dwa płatki: kolejka przejeżdża między nimi, a one trzymają drugą perłę.
import numpy as np
from siatka import A, PI, Bufor, _norm
from barwy import *
from drobne import bufor, kiosk, lawka, tarcza_zegara
from miejski_czesci import *
from miejski_tory import GRUNT, HALA_G, XH, ZE, ZP, ekspres
import miejski as T
from miejski import FRONT, GLOWNA, GRZB, LICO, POPZ, SPOD, TYL, WN

TURKUS = WODA
ZAMIANA = {KAMIEN: MUSZLA, KAMIEN_J: MUSZLA, KAMIEN_C: MACICA, GRANAT: TURKUS, COKOL: KAMIEN}
PWX, PWG, PZ, PR = 189.0, -48.6, 128.0, 13.0        # perła bramy: środek, wysokość, promień
MZ, MR = 36.0, 10.5                                  # perła w muszli od alei


def tasma(b, krzywe, m, gladko=False, odwroc=False):
    """Pasy między kolejnymi krzywymi (n, 3); lico po stronie d(krzywa) × d(kolejna)."""
    P = np.stack(krzywe, 1); b.siec(P[::-1] if odwroc else P, m, gladko)


class Muszla:
    """Muszla nad osią x: ogon w x0 (promień r0, strzałka h0), otwarta krawędź w x1 (r1, h1) wychylona w górze o `kapa`.
    Żebra biegną od ogona do krawędzi jak w wachlarzu, szkło między nimi rozszerza się od zera do `szklo` podziałki."""
    def __init__(s, gs, zw, x0, r0, h0, x1, r1, h1, kapa=8.0, zeber=13, szklo=.52): s.__dict__.update(gs=gs, zw=zw, x0=x0, r0=r0, h0=h0, x1=x1, r1=r1, h1=h1, kapa=kapa, zeber=zeber, szklo=szklo)

    def p(s, u, t, e=0.0):
        u, t = np.broadcast_arrays(np.asarray(u, float), np.asarray(t, float)); f = u ** 1.7 * .8 + u * .2; r, h = s.r0 + (s.r1 - s.r0) * f, s.h0 + (s.h1 - s.h0) * f; c, d = np.cos(t), np.sin(np.clip(t, 0, PI)); x = s.x0 + (s.x1 - s.x0) * u + np.sign(s.x1 - s.x0) * s.kapa * u ** 2 * d
        return np.stack([x, s.gs - (r + e) * c, s.zw + (h + e) * d], -1)

    def zbuduj(s, b, nx=6, detal=2):
        k = s.zeber; u = np.linspace(0, 1, nx + 1)[:, None]; zn = np.sign(s.x1 - s.x0); d = PI / k; w = d * s.szklo * u ** .8 / 2; odw = lambda P: P if zn > 0 else P[::-1]
        for j in range(k):
            a, c = j * d + w, (j + 1) * d - w; m = (a + c) / 2; ga = 1.1 if detal > 1.5 else .8; R = [s.p(u, a, 0), s.p(u, a, .5), s.p(u, m, ga), s.p(u, c, .5), s.p(u, c, 0)] if detal > 1.5 else [s.p(u, a, 0), s.p(u, m, ga), s.p(u, c, 0)]
            G = np.concatenate(R, 1); b.siec(odw(G), MUSZLA, detal > 1.5)          # wierzch żebra
            if detal > 1: b.siec(odw(np.concatenate([s.p(u, c, 0), s.p(u, m, -.7), s.p(u, a, 0)], 1)), MACICA, detal > 1.5)      # spód z macicy perłowej
        for j in range(1, k):
            a, c = j * d - w, j * d + w; b.siec(odw(np.concatenate([s.p(u, a, .1), s.p(u, c, .1)], 1)), SZYBA)
            if detal > 1.5:                                                    # poprzeczki szyb coraz szerszych ku krawędzi
                q = np.array([.45, .63, .81])[:, None]; v = d * s.szklo * q ** .8 / 2; b.prety(s.p(q, j * d - v, .15)[:, 0], s.p(q, j * d + v, .15)[:, 0], .3, .4, MOSIADZ, gora=(1, 0, .2))

    def krawedz(s, b, n=30, detal=2, gr=1.6):
        """Wywinięta warga na otwartym końcu: biały kant, linia światła, mosiądz."""
        t = np.linspace(0, PI, n + 1); zn = np.sign(s.x1 - s.x0); q = lambda e, dx: s.p(np.ones(n + 1), t, e) + A(zn * dx, 0, 0); K = [q(1.2, -2.2), q(gr + .5, -.6), q(gr + .5, .7), q(gr * .55, 1.3), q(.2, 1.3), q(-.5, .9), q(-.9, -.4), q(-.4, -2.0)] if detal > 1 else [q(1.0, -2), q(gr + .3, .8), q(-.6, .8)]
        tasma(b, K, [MUSZLA, MUSZLA, MUSZLA, LAMPA, MOSIADZ, MACICA, MACICA] if detal > 1 else [MUSZLA, LAMPA], detal > 1.5, zn > 0)

    def skrzela(s, b, inna, n=18, detal=2):
        """Szklany półksiężyc między krawędzią tej muszli a grzbietem następnej, schowanej pod nią."""
        t = np.linspace(.0, PI, n + 1); zn = np.sign(s.x1 - s.x0); P = s.p(np.full(n + 1, .97), t, -.5); x = P[:, 0]; u = np.clip((x - inna.x0) / (inna.x1 - inna.x0), 0, 1); f = u ** 1.7 * .8 + u * .2; r, h = inna.r0 + (inna.r1 - inna.r0) * f, inna.h0 + (inna.h1 - inna.h0) * f; Q = np.stack([x, inna.gs - r * np.cos(t), inna.zw + h * np.sin(t)], -1); tasma(b, [Q, P], GALERIA, False, zn > 0)
        if detal > 1.5: j = np.arange(2, n - 1, 2); b.prety(Q[j], P[j], .32, .6, MOSIADZ, gora=(1, 0, 0))


@bufor
def pien(b, h, r=.9, gora=3.4, n=8):
    """Smukły pień rozchylający się pod okapem jak palma."""
    u = np.linspace(0, 1, 7); b.toczenie((0, 0, 0), [(r * 1.5, 0), (r * 1.5, .5), *[(r * (1 - .3 * v) + (gora - r * .7) * max(0, (v - .55) / .45) ** 2.2, .5 + (h - .5) * v) for v in u]], [KAMIEN, *[MUSZLA] * 7], n)


@bufor
def palma(b, i=0):
    """Palma o wysokości 1: wygięty pień i osiem liści z obu stron."""
    b.lamana([(0, 0, 0), (.03, .01, .4), (.10, .02, .78)], .035, .035, DREWNO, gora=(0, 1, 0)); c = A(.10, .02, .78)
    for j in range(8):
        a = j * PI / 4 + i; d, w = A(np.cos(a), np.sin(a), 0), A(-np.sin(a), np.cos(a), 0) * .055; p, q, r = c, c + d * .19 + A(0, 0, .07), c + d * (.36 + .03 * (j % 3)) + A(0, 0, -.09 - .03 * (j % 2)); Q = [[p - w * .3, q - w, q + w, p + w * .3], [q - w, r, r, q + w]]; m = (ZIELEN, ZIELEN_J)[(j + i) % 2]; b.kw(Q, m); b.kw([v[::-1] for v in Q], ZIELEN)


def palmy(b, P, z, h, ziarno=0):
    r = np.random.default_rng(ziarno); [b.wstaw(palma(i), [(x, g, z, r.uniform(0, 6), h * r.uniform(.85, 1.2)) for j, (x, g) in enumerate(P) if j % 3 == i]) for i in range(3) if len(P) > i]


def platek(b, x, g, z0, z1, w, wyg, gr=2.4, kier=1, detal=2, fale=5, skret=0.0):
    """Płatek stojący na (x, g): połowa szerokości w, wysokość z0…z1. W górze pochyla się o `wyg` ku −kier i odchyla czubek o `skret` w x;
    `kier` — strona zewnętrzna (+g / −g). Zewnątrz żebra z porcelany zbiegają się ku czubkowi, między nimi szczeliny szkła, wewnątrz
    macica perłowa z mosiężnym unerwieniem, na krawędzi linia światła."""
    ns = 22 if detal > 1.5 else 10 if detal > 1 else 6; s = (1 - (1 - np.linspace(0, 1, ns + 1)) ** 1.55)[:, None]; W = w * (.74 + .92 * s - .62 * s ** 2) * np.sqrt(np.maximum(1 - s ** 2.6, 0)) + .05; lz = kier < 0; d = 1 / fale
    prof = ([-.86, -.5, 0, .5, .86], [.1, .8, 1.1, .8, .1]) if detal > 1.5 else ([-.8, 0, .8], [.1, 1.0, .1]) if detal > 1 else ([-1, 0], [0, .9]); u = np.array([-1 + (2 * j + 1) * d + q * d for j in range(fale) for q in prof[0]]); f = np.tile(prof[1], fale); f = np.concatenate([[0], f, [0]]) if detal > 1 else np.append(f, 0); u = np.concatenate([[-1], u, [1]]) if detal > 1 else np.append(u, 1)

    def pow(u, e):
        u = np.asarray(u, float)[None]; e = np.broadcast_to(np.asarray(e, float), (1, u.shape[1])); g1 = g + kier * (3.2 * np.sin(PI * s * .8) - wyg * s ** 2.2 + e * (1 - .55 * s) * (1 - .96 * s ** 8) - .34 * W * u ** 2 * (1 - .3 * s)); z = z0 + (z1 - z0) * (s - .05 * s * u ** 2 * (1 - s)); return np.stack(np.broadcast_arrays(x + skret * s ** 2.4 + W * u, g1, z), -1)
    G = lambda v: gr / 2 * (1 - .75 * np.asarray(v, float) ** 2) + .12; P = pow(u, G(u) + f * 1.25); v = np.linspace(-1, 1, 9 if detal > 1.5 else 7 if detal > 1 else 3); Q = pow(v, -G(v)); odw = lambda S, tyl: S.transpose(1, 0, 2) if lz != tyl else S.transpose(1, 0, 2)[::-1]
    m = np.full((len(u) - 1, ns), MUSZLA)
    if detal > 1:
        n = len(prof[0]); k = np.arange(n, (fale - 1) * n + 1, n); sr = ((s[:-1] + s[1:]) / 2).ravel(); m[k] = np.where((sr > .17) & (sr < .93), SZKLO_M, MUSZLA)
    b.siec(odw(P, False), m if lz else m[::-1], detal > 0); b.siec(odw(Q, True), MACICA, detal > 0)
    for i, zn in ((0, -1), (-1, 1)): a, c = P[:, i], Q[:, i]; o = A(zn * .5, 0, 0); tasma(b, [a, a + o, c + o, c], [MUSZLA, LAMPA, MOSIADZ], False, (zn > 0) != lz)
    if detal > 1:
        for q in (-.62, -.32, 0, .32, .62) if detal > 1.5 else (0,): h = .55 / w * (1.6 if q == 0 else 1); N = pow([q - h, q + h], -G([q, q]) - .12); K = [N[1:-1, 0], N[1:-1, 1]]; tasma(b, K, MOSIADZ, False, not lz)


def perla(b, x, g, z, r, katy, detal=2):
    """Kula z macicy perłowej; pod kątami `katy` ma płaskie lica z tarczami zegara w mosiężnych pierścieniach."""
    n = 32 if detal > 1.5 else 16 if detal > 1 else 8; t = np.linspace(-PI / 2, PI / 2, (n // 2 if detal > 1.5 else n // 2) + 1); a = np.arange(n) * 2 * PI / n; D = np.stack([np.outer(np.cos(t), np.cos(a)), np.outer(np.cos(t), np.sin(a)), np.repeat(np.sin(t)[:, None], n, 1)], -1) * r; h = r * .70; rt = r * .70
    for k in katy: v = A(np.sin(k), -np.cos(k), 0); q = D @ v; D = D - np.maximum(q - h, 0)[..., None] * v
    b.siec((D + A(x, g, z)).transpose(1, 0, 2), MACICA, True, zwin_u=True)
    for k in katy:
        q = Bufor(); q.toczenie((0, 0, 0), [(rt * 1.14, h - .3), (rt * 1.16, h + r * .07), (rt * 1.07, h + r * .11), (rt * 1.0, h + r * .06)], [MOSIADZ, MOSIADZ, LAMPA], n, 'g')
        if detal > 1.5: tarcza_zegara(q, 0, -h - r * .06, 0, rt * .98, obwod=24)
        else: q.wielokat(np.column_stack([rt * np.cos(a), 0 * a - h - r * .07, rt * np.sin(a)]), TARCZA)
        b.wstaw(q, [(x, g, z, k)])


# ── muszle ──
def muszle(b, detal=2):
    nx = 6 if detal > 1.5 else 4 if detal > 1 else 3; k = 13 if detal > 1 else 7; G = GLOWNA; n = 30 if detal > 1.5 else 14 if detal > 1 else 10
    for s, H in ((-1, (47, 41, 36)), (1, (51, 47, 43))):                       # hala ekspresu: trzy łuski z każdej strony, po prawej wyższe, w stronę bramy
        M = [Muszla(G.gs, G.zw, s * x0, r - 3.5, h * .74, s * x1, r, h, kapa, k) for (x0, x1, kapa), h, r in zip(((46, 88, 7), (80, 128, 7), (120, XH - 4, 8)), H, (37.5, 36.5, 36.0))]
        for i, m in enumerate(M): m.zbuduj(b, nx, detal); m.krawedz(b, n, detal); m.skrzela(b, M[i + 1], 18 if detal > 1.5 else 10, detal) if i < 2 and detal > 1 else None
        wlot(b, s, M[2], detal)
    q = Bufor(); N = [Muszla(0, 62, -22, 40, 33, -64, 48.5, 47, 6, k + 2), Muszla(0, 62, 20, 38, 32, -30, 46, 41.5, 6, k + 2), Muszla(0, 62, 10, 38, 28, 58, 47.5, 42, 6, k + 2)]      # lokalne x to g: trzy łuski nawy poprzecznej
    for i, m in enumerate(N): m.zbuduj(q, nx, detal); m.krawedz(q, n, detal) if i else None
    if detal > 1: N[1].skrzela(q, N[0], 18, detal)
    b.wstaw(q, [(0, 0, 0, PI / 2)]); return N


def wlot(b, s, m, detal=2):
    """Koniec hali: wachlarz w otwartej muszli, belka z tablicą, szklane ściany wokół wjazdu ekspresu."""
    e = float(ekspres(s * XH)); n = 24 if detal > 1.5 else 10
    def f(q):
        xl, r, h, zs, zb = s * m.gs, m.r1 - 1.2, m.h1 - 1.2, m.zw, 17.2; q.witraz(xl, r, zs, h, zb + 1.2, 3.0, GALERIA if detal else SZKLO_M, MOSIADZ_C, piony=7 if detal > 1.5 else 3, gr=.4, gl=.8, wachlarz=0, n=n); o = A(xl, 2.4, zb + 1); t = np.linspace(.10, PI - .10, 13 if detal > 1 else 7); E = np.column_stack([xl - r * np.cos(t), 0 * t + 2.4, zs + h * np.sin(t)])
        q.prety(o + (E - o) * .12, E, .9, 1.0, MUSZLA, gora=(0, 1, 0)); v = np.linspace(0, PI, n + 1)
        for f0 in (.36, .62, .84) if detal > 1.5 else (.6,): q.lamana(np.column_stack([xl - r * f0 * np.cos(v), 0 * v + 2.3, zb + 1 + (zs + h - zb - 1) * f0 * np.sin(v)]), .7, .4, MOSIADZ, gora=(0, 1, 0))
        q.pudlo(xl - r, xl + r, -.6, 3.6, zb - 2.2, zb + 1.2, MUSZLA, 'x- x+', faza=.8); T.lico(q, xl - r + 2, xl + r - 2, -.7, zb - 1.5, zb + .5, TABLICA)
        for a, c in ((xl - r, s * e - 7.4), (s * e + 7.4, xl + r)):
            T.lico(q, a, c, 2.6, ZP, zb - 2.2, GALERIA); mm = max(1, round((c - a) / (4 if detal > 1.5 else 10))); x = np.linspace(a, c, mm + 1); q.skrzynie(np.column_stack([x, 0 * x + 2.5, 0 * x + ZP]), (.4, .9, zb - 2.2 - ZP), MUSZLA, 'z- z+')
        for x in (s * e - 8.9, s * e + 8.9): q.wstaw(pien(zb - 2.2 - SPOD, 1.0, 2.4, 8), [(x, 1.4, SPOD)])
    obroc(b, f, x=s * XH, kat=s * PI / 2)
    def h(q):                                                                  # koniec hali kolejki: szkło pod falą okapu, wjazd z tablicą
        Z = lambda v: s * v; g = np.array([-66.0, -61, -55, -53.6, -40.4, -35, -29, -23]); d = dach(np.full(len(g), s * XH), g, 59.5, (XH - 59.5) / 5)[:, 2] - .8; tor = [(i, g[i], g[i + 1]) for i in range(len(g) - 1)]
        for i, a0, c0 in tor:
            zd = 11.4 if i == 3 else ZP; P = [(Z(a0), 2, zd), (Z(c0), 2, zd), (Z(c0), 2, d[i + 1]), (Z(a0), 2, d[i])]; q.kw([P if s > 0 else P[::-1]], GALERIA)
        q.prety([(Z(v), 1.9, ZP) for v in g], [(Z(v), 1.9, z) for v, z in zip(g, d)], .45, .9, MUSZLA, gora=(0, 1, 0)); a0, c0 = sorted((Z(-54), Z(-40))); q.pudlo(a0, c0, .8, 2.4, 9.8, 11.4, MUSZLA, 'x- x+', faza=.4); T.lico(q, a0 + 1.4, c0 - 1.4, .7, 10.1, 11.1, TABLICA)
        v = np.linspace(LICO - 1, GRZB[0], 11 if detal > 1.5 else 5); w = dach(np.full(len(v), s * XH), v, 59.5, (XH - 59.5) / 5)[:, 2] - .3; q.lamana(np.column_stack([s * v, 0 * v - .2, w]), 1.6, 1.3, MUSZLA, gora=(0, 1, 0)); q.lamana(np.column_stack([s * v, 0 * v - 1.02, w - .3]), .2, .3, LAMPA, gora=(0, 1, 0))
        # hol pod torami: krawędź płyty jak okap, niżej pnie i szkło
        a0, c0 = sorted((Z(LICO + 4), Z(TYL))); [(q.profil([(3, SPOD), (.2, SPOD + .3), (-1.0, SPOD + 1.4), (-1.2, SPOD + 2.8), (-.6, ZP + .5), (.6, ZP + .5)], y0, y1, [MACICA, LAMPA, MUSZLA, MUSZLA, MUSZLA], zamkniety=False), [q.wielokat([(y, v, w) for v, w in ((3, SPOD), (.2, SPOD + .3), (-1.0, SPOD + 1.4), (-1.2, SPOD + 2.8), (-.6, ZP + .5), (.6, ZP + .5), (3, ZP))][::o], MUSZLA) for y, o in ((y0, -1), (y1, 1))]) for y0, y1 in T.poza_torami(s)]; T.lico(q, a0, c0, 3, GRUNT, SPOD, GALERIA); k = np.linspace(a0, c0, 7); [q.wstaw(pien(SPOD - GRUNT, 1.0, 5.0, 8 if detal > 1.5 else 5), [(u, 1.6, GRUNT)]) for u in k]; q.pudlo(a0, c0, 2.4, 3.2, -14, -13.4, MOSIADZ, 'x- x+')
    if detal: obroc(b, h, x=s * XH, kat=s * PI / 2)


def paszcza(b, detal=2, przod=True):
    """Czoło nawy poprzecznej: warga od gruntu po szczyt, w niej wachlarz żeber z perłą w zawiasie; niżej balkon, tablica i trzy bramy z owalnych łuków."""
    g = LICO; n1, n2 = (8, 28) if detal > 1.5 else (5, 14) if detal > 1 else (3, 10); zs = 62.0; zl = np.linspace(GRUNT, zs, n1 + 1)[:-1]; t = np.linspace(0, PI, n2 + 1); H = 47.0 if przod else 42.0; R0 = 48.5
    def warga(e, dg):
        w = R0 + 10.5 * ((zs - zl) / (zs - GRUNT)) ** 1.9; kapa = -2.0 * ((zl - GRUNT) / (zs - GRUNT)); L = np.column_stack([-(w + e), g + dg + kapa * 0, zl]); S = np.column_stack([-(R0 + e) * np.cos(t), g + dg - 5.0 * np.sin(t), zs + (H + e) * np.sin(t)]); P = L[::-1].copy(); P[:, 0] *= -1; return np.concatenate([L, S, P])
    b.siec(np.stack([warga(e, d) for e, d in ((-1.2, 7), (-1.6, 3.0), (-1.0, .6), (-.4, -.4), (.5, -1.0), (1.3, -1.0), (2.6, -.9), (4.4, -.1), (5.4, 1.8), (5.2, 5.0), (3.4, 10.0))] if detal > 1 else [warga(e, d) for e, d in ((-1.4, 6), (-1.0, .4), (.6, -1), (4.6, 0), (4.8, 6))], 1), [MACICA, MACICA, MUSZLA, LAMPA, MOSIADZ, MUSZLA, MUSZLA, MUSZLA, MUSZLA, MUSZLA] if detal > 1 else [MACICA, LAMPA, MUSZLA, MUSZLA], detal > 1.5)
    # wachlarz: szkło i żebra z zawiasu pod perłą
    zb, o = 22.0, A(0, g + 6.0, MZ - 6); k = 21 if detal > 1.5 else 13 if detal > 1 else 9; W = warga(-1.2, 7.0); W = W[W[:, 2] >= zb]; W = np.concatenate([[[W[0, 0], W[0, 1], zb]], W, [[W[-1, 0], W[-1, 1], zb]]]); W[:, 1] = g + 7.0 - 3.6 * np.clip((W[:, 2] - zs) / 45, 0, 1); c = A(0, g + 7.0, zb); b.tr(np.stack([np.broadcast_to(c, W[1:].shape), W[1:], W[:-1]], 1), GALERIA)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(W, axis=0), axis=1))]); q = np.linspace(.035, .965, k) * s[-1]; E = np.column_stack([np.interp(q, s, W[:, i]) for i in range(3)]) + A(0, -.8, 0); d = E - o; S0, S1 = o + d * .15, E
    for i in range(k):                                                         # żebro szerokie przy wardze, wąskie przy perle
        v = _norm(np.cross(d[i], A(0, 1, 0))); a0, a1 = v * .35, v * (1.5 if i % 2 == 0 else .7); y = A(0, -1.0, 0); m = MUSZLA if i % 2 == 0 else MOSIADZ; P = [S0[i] - a0, S0[i] + a0, S1[i] + a1, S1[i] - a1]; b.kw([[p + y for p in P][::-1], [P[0], P[0] + y, P[3] + y, P[3]][::1], [P[1], P[2], P[2] + y, P[1] + y]], m)
        if detal > 1: b.kw([P], m)
    for f in (.40, .62, .82) if detal > 1.5 else (.6,):                        # łuki przyrostu między żebrami, lekko wycięte w ząbki
        v = np.linspace(.035, .965, (k - 1) * (2 if detal > 1.5 else 1) + 1) * s[-1]; Q = np.column_stack([np.interp(v, s, W[:, i]) for i in range(3)]) + A(0, -1.2, 0); ff = f - (.022 * (np.arange(len(v)) % 2 == 0) if detal > 1.5 else 0); b.lamana(o + (Q - o) * np.reshape(ff, (-1, 1)), 1.0, .5, MOSIADZ, gora=(0, 1, 0))
    perla(b, 0, g + 4.0, MZ, MR, (0,), detal); b.toczenie((0, g + 4.0, 0), [(4.0, zb), (3.0, zb + 1.5), (7.0, MZ - 8.2), (8.6, MZ - 6.6), (8.0, MZ - 6.4)], [MUSZLA, MUSZLA, MOSIADZ, LAMPA], 18 if detal > 1.5 else 8)
    # dolna ściana: trzy owalne bramy, balkon, tablica
    X = lambda z: R0 + 10.5 * ((zs - z) / (zs - GRUNT)) ** 1.9; kn = 14 if detal > 1.5 else 6; br = [(c, 11.5, -19.0, 19.0) for c in (-28.5, 0, 28.5)]; w0 = X(-10) - .5; b.sciana_z_lukami(-w0, w0, GRUNT, 4.0, g + 1.6, g + 8, br, MUSZLA, MACICA, n=kn); P = lambda p, m, x: b.profil(p, -x, x, m, zamkniety=False)
    for c, w, z1, h in br:
        b.archiwolta(c, w, z1, h, g + 1.6, MUSZLA, 1.5, 1.5, kn, dol=GRUNT + .2)
        if detal > 1.5: b.archiwolta(c, w - .4, z1, h - .4, g + 1.8, LAMPA, .4, 1.0, kn, dol=GRUNT + .2)
        if detal > 1: b.witraz(c, w, z1, h, -8.0, g + 6, GALERIA, MUSZLA, piony=0, gr=.5, gl=.8, wachlarz=7 if detal > 1.5 else 5, pierscienie=(), n=kn, szyba=False)
    P([(g + 1.6, 4.0), (g - 2.4, 4.9), (g - 3.2, 5.6), (g - 3.2, 6.4), (g - 2.6, 7.0), (g + 1.0, 7.0), (g + 1.0, 7.6)], [MACICA, MUSZLA, MUSZLA, MUSZLA, DREWNO, MUSZLA], X(5) - 1); P([(g - 3.25, 5.75), (g - 3.25, 6.15)], LAMPA, X(5) - 1); P([(g + 1.0, 7.6), (g + .5, 7.8), (g + .5, 8.4), (g + .9, 8.6)], MOSIADZ, X(8) - 1); P([(g + .9, 8.6), (g + .9, 18.6)], TABLICA, X(8.6) - 2); P([(g + .9, 18.6), (g + .5, 18.8), (g + .5, 19.4), (g + .9, 19.6), (g - .8, 20.4), (g - .8, 21.6), (g + .2, 22.0), (g + 7.0, 22.0)], [MOSIADZ, MOSIADZ, MOSIADZ, MUSZLA, MUSZLA, MUSZLA, MUSZLA], X(18) - 1)
    if detal > 1.5: poreczka(b, (-X(7) + 1.4, g - 2.7, 7.0), (X(7) - 1.4, g - 2.7, 7.0))
    for s in (-1, 1):                                                          # mur za wargą, między nią a ścianą nawy
        y = [(s * (R0 + 3.2), g + 9.5, zs), (s * 48, -57.0, zs), (s * 48, -57.0, 0), (s * (X(0) + 3.2), g + 9.5, 0)]; b.kw([y if s < 0 else y[::-1]], MUSZLA); z = [(s * (X(GRUNT) + 3), g + 9.5, GRUNT), (s * (X(0) + 3.2), g + 9.5, 0), (s * 48, -56, 0), (s * 48, -56, GRUNT)]; b.kw([z if s < 0 else z[::-1]], MUSZLA)


# ── skrzydła z falującymi okapami ──
def fala(x, x0, a): return .5 - .5 * np.cos(2 * PI * (x - x0) / a)          # 0 przy pniach, 1 w osi pola


def okap(b, x0, x1, n, z, g0, A0, wys=1.3, detal=2, porecz=True, taras=POSADZKA):
    """Falujący w planie biały okap: od ściany g0 do fali o amplitudzie A0, pod spodem światło, na wierzchu balustrada."""
    a = (x1 - x0) / n; k = 8 if detal > 1.5 else 4 if detal > 1 else 2; x = np.linspace(x0, x1, n * k + 1); w = LICO + .4 - A0 * fala(x, x0, a); c = lambda d, h: np.column_stack([x, w + d, 0 * x + z + h]); s = lambda h: np.column_stack([x, 0 * x + g0, 0 * x + z + h])
    K = [s(-wys), c(1.6, -wys * .8), c(.9, -wys * .62), c(.15, -wys * .3), c(0, .05), c(.25, .3), c(.7, .36), s(.36)] if detal > 1 else [s(-wys), c(.4, -wys * .6), c(0, .1), s(.36)]
    tasma(b, K, [MACICA, LAMPA, MUSZLA, MUSZLA, MUSZLA, MUSZLA, taras] if detal > 1 else [MACICA, MUSZLA, taras], False)
    if porecz and detal > 1.5: q = c(.45, 1.35); b.lamana(q, .12, .10, MOSIADZ); tasma(b, [c(.45, .4), c(.45, 1.3)], GALERIA); b.prety(c(.45, .3)[::2], q[::2], .09, .09, MOSIADZ)


def skrzydlo(b, x0, x1, n, detal=2, ekrany=True):
    a = (x1 - x0) / n; xs = x0 + (np.arange(n) + .5) * a; fx = x0 + np.arange(n + 1) * a; g = LICO; gs = g + 4.6; P = lambda p, m: b.profil(p, x0, x1, m, zamkniety=False)
    P([(gs, GRUNT + .4), (gs, GRUNT + 1.1)], KAMIEN); P([(gs, GRUNT + 1.1), (gs, -14.5)], CIEPLE); P([(gs, -14.5), (gs - .3, -14.4), (gs - .3, -12.4), (gs, -12.3), (gs, -9.6)], [MOSIADZ, TURKUS, MOSIADZ, MUSZLA])
    okap(b, x0, x1, n, -8.9, gs, 2.6, 1.5, detal, False, MUSZLA); P([(g + 1.0, -8.6), (g + 1.0, -8.0), (g + .7, -7.8), (g + .7, -7.5)], [MUSZLA, MOSIADZ, MOSIADZ]); P([(g + .7, -7.5), (g + .7, -1.1)], TABLICA); P([(g + .7, -1.1), (g + .7, -.7)], MOSIADZ); okap(b, x0, x1, n, .7, g + 3.4, 3.2, 1.5, detal)
    # szkło hali do samej fali okapu
    k = 10 if detal > 1.5 else 4 if detal > 1 else 2; x = np.linspace(x0, x1, n * k + 1); d, h = np.column_stack([x, 0 * x + g + 2.6, 0 * x + ZP]), dach(x, g + 2.6, x0, a) - A(0, 0, .5); tasma(b, [d, h], GALERIA)
    if detal: j = np.arange(0, n * k + 1, 2 if detal > 1.5 else 4 if detal > 1 else 2); b.prety(d[j] - A(0, .3, 0), h[j] - A(0, .3, 0), .34, .8, MUSZLA, gora=(0, 1, 0))
    if detal > 1: P([(g + 2.3, 7.2), (g + 1.9, 7.3), (g + 1.9, 7.6), (g + 2.3, 7.7)], MOSIADZ)
    for u in fx: b.wstaw(pien(-10.2 - GRUNT, 1.0, 4.4, 9 if detal > 1.5 else 6 if detal > 1 else 4), [(float(np.clip(u, x0 + 1.2, x1 - 1.2)), g + 1.6, GRUNT)]); b.wstaw(pien(17.6, .62, 3.2, 8 if detal > 1.5 else 5 if detal > 1 else 4), [(float(np.clip(u, x0 + 1.2, x1 - 1.2)), g + .6, .9)]) if detal else None
    if detal == 1.5: v = (xs[:, None] + a * np.array([-.3, -.1, .1, .3])).ravel(); b.skrzynie(np.column_stack([v, 0 * v + gs - .15, 0 * v + GRUNT + 1.1]), (.3, .3, 17.4), MUSZLA, 'z- z+ g+'); P([(gs, -27.6), (gs - .25, -27.6), (gs - .25, -27.2), (gs, -27.2)], MOSIADZ)
    for c in xs if detal > 1.5 else ():
        q = Bufor(); T.sklep(q, c, a * .40, gs, -15.9); przemaluj(q, {GRANAT: TURKUS}); b.wstaw(q, [(0, 0, 0)])


def dach(x, g, x0, a):
    """Punkty falującego dachu hali kolejki: nad perłowym szkłem unosi się w osi każdego pola, ku środkowi dworca wygładza się i rośnie."""
    v = np.clip((np.asarray(g, float) - (LICO - 4)) / (GRZB[0] - LICO + 4), 0, 1); x = np.asarray(x, float); f = fala(x, x0, a); return np.stack(np.broadcast_arrays(x, np.asarray(g, float), 17.6 + 5.4 * f * (1 - v) ** 1.2 + (13.5 + 2.0 * f) * np.sin(v * PI / 2) ** 1.3 - 5.0 * v ** 4), -1)


def okap_hali(b, x0, x1, n, detal=2):
    """Dach hali kolejki: biała fala z liściastym świetlikiem w każdym polu."""
    a = (x1 - x0) / n; m = 9 if detal > 1.5 else 6 if detal > 1 else 4; v = np.linspace(0, 1, m + 1); q = 2 if detal > 1.5 else 1
    for i in range(n):
        c = x0 + (i + .5) * a; l = a * .30 * np.sin(PI * np.clip((v - .10) / .84, 0, 1)) ** .75; K = []
        for f in np.linspace(-a / 2, 0, q + 1)[:-1]: K.append(c + f - l * (0 if f == -a / 2 else .55))
        X = np.stack([*K, c - l, c + 0 * l, c + l, *[2 * c - w for w in K[::-1]]], 0); fal = fala(X, x0, a); G = LICO - 4 - (0) + 3.2 * (1 - fal) * (1 - v) + (GRZB[0] - LICO + 4) * v; G = np.where(v == 0, LICO - .6 - 3.2 * fal, G); P = dach(X, G, x0, a); nu = X.shape[0]; w = np.full((nu - 1, m), MUSZLA); j = len(K)
        L = np.repeat(((v[:-1] + v[1:]) / 2 > .10)[None], 2, 0) & np.repeat(((v[:-1] + v[1:]) / 2 < .94)[None], 2, 0); w[j:j + 2] = np.where(L, SZYBA, MUSZLA); b.siec(P, w, False)
        if detal > 1:
            b.siec((P - A(0, 0, .9))[::-1], np.where(w == SZYBA, SZYBA, MACICA)[::-1], False)
            for e in (j, j + 2): b.lamana(P[e, 1:-1] + A(0, 0, .25), .5, .5, MOSIADZ)
            if detal > 1.5: b.prety(P[j, 2:-2] + A(0, 0, .1), P[j + 1, 2:-2] + A(0, 0, .1), .22, .3, MOSIADZ); b.prety(P[j + 1, 2:-2] + A(0, 0, .1), P[j + 2, 2:-2] + A(0, 0, .1), .22, .3, MOSIADZ)
    k = 8 if detal > 1.5 else 4 if detal > 1 else 2; x = np.linspace(x0, x1, n * k + 1); e = dach(x, LICO - .6 - 3.2 * fala(x, x0, a), x0, a); e[:, 2] = dach(x, 0 * x + LICO - 4, x0, a)[:, 2]; D = lambda dg, dz: e + A(0, dg, dz)          # zaokrąglona krawędź z linią światła
    tasma(b, [D(1.4, -1.5), D(.5, -1.45), D(-.2, -.9), D(-.35, -.3), D(0, .05)] if detal > 1 else [D(.5, -1.4), D(0, .05)], [MACICA, LAMPA, MUSZLA, MUSZLA] if detal > 1 else MUSZLA)


# ── brama z płatków ──
def brama(b, detal=2):
    """Dwa płatki po bokach torów kolejki: niższy od alei, wyższy od miasta. Między nimi perła z tarczami na cztery strony, pod nią kielich."""
    x, g = PWX, PWG; platek(b, x, g - 13.4, GRUNT, 117.0, 15.8, 6.0, 3.4, -1, detal, 6 if detal > 1 else 2, 3.0); platek(b, x, g + 16.5, GRUNT, 214.0, 18.6, 17.0, 4.2, 1, detal, 7 if detal > 1 else 2, -9.0)
    perla(b, x, g, PZ, PR, (0, PI / 2, PI, -PI / 2) if detal > 1 else (0, -PI / 2), detal); n = 20 if detal > 1.5 else 8
    b.toczenie((x, g, 0), [(2.4, 70), (2.0, 84), (3.4, 98), (8.6, 112), (10.8, 118.5), (11.4, 119), (10.0, 119.4)], [MACICA, MACICA, MUSZLA, MUSZLA, LAMPA, MOSIADZ], n, sg=.86)
    for z, w, h in ((21.0, 14.4, 1.8), (45, 14.4, 1.4), (70, 12.5, 1.4)) if detal else ((21, 14.4, 2),):      # pomosty spinające płatki: tarasy z ogrodem i basenem
        o = lambda e: [(x + (w + e) * np.cos(k) * (1.0 if abs(np.cos(k)) < .9 else 1.0), g + 1.5 + (12.2 + e) * np.sin(k)) for k in np.arange(n) * 2 * PI / n]; b.slup([(o(-2), z - h), (o(0), z - h * .5), (o(0), z + .4), (o(-.5), z + .5)], [MACICA, MUSZLA, LAMPA if z > 30 else MUSZLA], dol=True, gora=False); b.wielokat([(*p, z + .5) for p in o(-.5)], POSADZKA)
        if detal > 1.5: b.wielokat([(x + (w - 5) * np.cos(k), g + 1.5 + 7 * np.sin(k), z + .62) for k in np.arange(16) * PI / 8], WODA); palmy(b, [(x + s * (w - 3), g + 1.5 + v) for s in (-1, 1) for v in (-4, 4)], z + .5, 6.5, int(z))
    # przyziemie: wejście od alei w szczelinie płatka, po bokach szkło pod torami
    for s in (-1, 1):
        def f(q): T.lico(q, -11.5, 11.5, -11.0, GRUNT, -4.4, GALERIA if detal else CIEPLE); q.skrzynie([(u, -11.1, GRUNT) for u in np.linspace(-11, 11, 6 if detal > 1.5 else 3)], (.5, .9, -4.4 - GRUNT), MUSZLA, 'z- z+'); T.lico(q, -11.5, 11.5, -8, GRUNT, -6, CIEPLE); q.pudlo(-12, 12, -12.6, -9, -20.6, -19.4, MUSZLA, 'x- x+', faza=.4); q.pudlo(-12, 12, -12.65, -12.6, -20.2, -19.9, LAMPA, 'x- x+ g+ z- z+')
        obroc(b, f, x, g, kat=s * PI / 2)
    def w(q): kn = 10 if detal > 1.5 else 5; q.archiwolta(0, 7, -20, 12, -21.0 + 1.6, MUSZLA, 1.6, 2.2, kn, dol=GRUNT); q.archiwolta(0, 6.7, -20, 11.7, -20.4, LAMPA, .4, .8, kn, dol=GRUNT); t = np.linspace(0, PI, kn + 1); q.wielokat([(-7, -20.1, GRUNT), (7, -20.1, GRUNT), *[(7 * np.cos(v), -20.1, -20 + 12 * np.sin(v)) for v in t]], CIEPLE); q.skrzynie([(u, -20.3, GRUNT) for u in (-4.6, -1.6, 1.6, 4.6)], (.3, .4, 20), MOSIADZ, 'z- z+ g+')
    obroc(b, w, x, g, kat=0)


# ── otoczenie ──
def tarasy(b, s, detal=2):
    """Kaskada basenów przy końcu hali: trzy półokrągłe stopnie schodzące spod torów na plac, woda przelewa się z góry na dół."""
    xc, gc = s * (XH + 1), 31.0; n = 20 if detal > 1.5 else 8; t = np.linspace(-PI / 2, PI / 2, n + 1); o = lambda r: np.column_stack([xc + s * r * np.cos(t), gc + r * .82 * np.sin(t)])
    for i, (r, z) in enumerate(((44, -27.6), (32, -21.8), (20, -16.0))):
        zd = z - 6.0 if i else GRUNT; K = lambda e, h: np.column_stack([o(r + e), 0 * t + h]); C = [K(-1.6, zd), K(-1.0, z - 1.8), K(.5, z - 1.0), K(.8, z), K(.5, z + .5), K(-.6, z + .5), K(-.6, z)]; tasma(b, C, [KAMIEN if i == 0 else MACICA, LAMPA, MUSZLA, MUSZLA, MUSZLA, MUSZLA], False, s < 0); P = K(-.6, z); b.tr(np.stack([np.broadcast_to(A(xc, gc, z), P[1:].shape), P[:-1], P[1:]] if s > 0 else [np.broadcast_to(A(xc, gc, z), P[1:].shape), P[1:], P[:-1]], 1), DREWNO)
        a, c = K(-1.8, z + .3), K(-9.5 if i < 2 else -13.0, z + .3); d = slice(n // 5, n - n // 5 + 1); tasma(b, [a[d], c[d]] if s > 0 else [c[d], a[d]], WODA)
        if detal: tasma(b, [K(.95, zd + .2)[n // 2 - 1:n // 2 + 2], K(.95, z + .55)[n // 2 - 1:n // 2 + 2]], WODA, False, s < 0)
        if detal > 1.5: palmy(b, [tuple(K(-3, 0)[j, :2]) for j in (1, 2, n - 2, n - 1)], z, 7.5, i)


@bufor
def parasol(b, i=0): b.toczenie((0, 0, 0), [(.07, 0), (.07, 2.5)], MOSIADZ, 4); b.toczenie((0, 0, 0), [(1.7, 2.35), (0, 3.0)], (KORAL if i == 9 else (BIEL, TURKUS)[i % 2]), 8, gladko=False); b.pudlo(-.9, .9, 1.0, 1.7, .25, .4, BIEL, 'z-')


def plac(b, detal=2):
    z = GRUNT + .15; plaszcz(b, -300, 300, -70, 105, z, POSADZKA); b.pudlo(-300, 300, -70.4, -70, GRUNT, z, MUSZLA, 'z- g+ z+')
    n = 30 if detal > 1.5 else 10; k = np.arange(n) * 2 * PI / n
    def basen(x, g, rx, rg, f):                                                # laguna o miękkim brzegu
        r = lambda e: [(x + (rx + e) * np.cos(v) * (1 + .13 * np.cos(2 * v + f)), g + (rg + e) * np.sin(v) * (1 + .16 * np.cos(3 * v + f))) for v in k]; b.slup([(r(2.2), z), (r(2.2), z + .5), (r(.4), z + .6), (r(0), z + .25)], [MUSZLA, DREWNO, MUSZLA], dol=False, gora=False); b.wielokat([(*p, z + .25) for p in r(0)], WODA)
    for s in (-1, 1): basen(s * 256, 60, 26, 15, s); basen(s * 262, -22 if s < 0 else -14, 22, 12, 2 * s)
    basen(0, 86, 20, 8, .5)
    if detal:                                                                  # falujący brukowany pas i trawniki wzdłuż placu
        x = np.linspace(-300, 300, 61 if detal > 1.5 else 21)
        for g, m, w in ((68, KAMIEN_C, 1.2), (73, TURKUS, .6)): q = g + 1.6 * np.sin(x / 9); tasma(b, [np.column_stack([x, q, 0 * x + z + .03]), np.column_stack([x, q + w, 0 * x + z + .03])], m)
        for s in (-1, 1):
            for x0, x1 in ((40, 104), (120, 184)): v = np.linspace(x0, x1, 13 if detal > 1.5 else 5); w = np.sin(PI * (v - x0) / (x1 - x0)) ** .5 * 5.0; a, c = (np.column_stack([s * v, 90 + e * w, 0 * v + z + .5]) for e in (-1, 1)); tasma(b, [a, c], ZIELEN_J, False, s < 0); tasma(b, [a - A(0, .5, .5), a - A(0, .5, 0), a], MUSZLA, False, s < 0); tasma(b, [c, c + A(0, .5, 0), c + A(0, .5, -.5)], MUSZLA, False, s < 0)
        for s in (-1, 1): tarasy(b, s, detal)
    if detal > 1.5:
        palmy(b, [(s * v, 90 + d) for s in (-1, 1) for x0 in (40, 120) for v, d in ((x0 + 14, 1), (x0 + 26, -2), (x0 + 38, 2), (x0 + 50, -1))] + [(s * 256 + 31 * np.cos(v), 60 + 19 * np.sin(v)) for s in (-1, 1) for v in np.arange(7) * .9] + [(s * v, -63.5) for s in (-1, 1) for v in (222, 240, 258)], z + .3, 10.5, 3)
        for i in range(2): b.wstaw(parasol(i), [(s * 256 + 29.5 * np.cos(v), 60 + 17.6 * np.sin(v), z, v) for s in (-1, 1) for v in np.arange(8) * .78 + .4 + .39 * i])
        b.wstaw(lampa_placu(7.5), [(s * x, 80, z) for s in (-1, 1) for x in (30, 112, 200)] + [(s * x, -68.9, z) for s in (-1, 1) for x in (82, 124, 232, 276)])


def dworzec(detal=2):
    if detal == 0: return daleki()
    f = 1.5 if detal > 1 else 1; b = Bufor(); wsp = Bufor(); T.mury(wsp, detal); T.arkada_srodkowa(wsp, detal); T.perony(wsp, detal); T.hol(wsp, detal); T.meble(wsp) if detal > 1 else None; przemaluj(wsp, ZAMIANA); b.wstaw(wsp, [(0, 0, 0)])
    muszle(b, detal); paszcza(b, detal); q = Bufor(); paszcza(q, f, False); b.wstaw(q, [(0, -4, 0, PI)]); q = Bufor()
    for x0, x1 in ((-XH, -59.5), (59.5, XH)):
        skrzydlo(b, x0, x1, 5, detal); okap_hali(b, x0, x1, 5, detal); skrzydlo_tyl(q, x0, x1, 5, f)
    b.wstaw(q, [(0, -8, 0, PI)]); brama(b, detal); plac(b, detal); return b


def skrzydlo_tyl(b, x0, x1, n, detal):
    """Strona placu: te same okapy, zamiast fali dachu balkon pod muszlami."""
    skrzydlo(b, x0, x1, n, detal); okap(b, x0, x1, n, 21.6, WN - 1, 3.4, 2.2, detal, False, MUSZLA)


def daleki():
    """Poziom 0: warga z wachlarzem, łuski muszli w białe i szklane pasy, fala dachu, dwa płatki i perły."""
    b = Bufor(); plaszcz(b, -300, 300, -70, 105, GRUNT + .15, POSADZKA); g = LICO; zs = 62.0; R0 = 48.5
    def lupina(q, m, k=5, nx=1):                                               # żebra i kliny szkła bez grubości, krawędź jako wstęga
        u = np.linspace(0, 1, nx + 1)[:, None]; zn = np.sign(m.x1 - m.x0); d = PI / k; w = d * .56 * u ** .8 / 2; T0 = np.concatenate([np.concatenate([j * d + (w if j else 0 * w), (j + 1) * d - (w if j < k - 1 else 0 * w)], 1) for j in range(k)], 1); P = m.p(u, T0, .3); M = np.array([[MUSZLA, SZKLO_M] * k][0][:-1])[None].repeat(nx, 0); q.siec(P if zn > 0 else P[::-1], M)
        t = np.linspace(0, PI, 8); f = lambda e, dx: m.p(np.ones(8), t, e) + A(zn * dx, 0, 0); tasma(q, [f(1.8, -2), f(2.0, 1), f(-1.0, 1)], [MUSZLA, MUSZLA], False, zn > 0)
    for s, H in ((-1, (47, 41, 36)), (1, (51, 47, 43))):
        for x0, x1, h, r in zip((46, 80, 120), (88, 128, XH - 4), H, (37.5, 36.5, 36.0)): lupina(b, Muszla(GLOWNA.gs, GLOWNA.zw, s * x0, r - 3.5, h * .74, s * x1, r, h, 7))
        def f(q, s=s, h=H[2]): t = np.linspace(0, PI, 7); q.wielokat([(s * GLOWNA.gs + 35 * np.cos(v), 2, GLOWNA.zw + h * np.sin(v)) for v in t], SZKLO_M); T.lico(q, *sorted((s * -17, s * 54)), 2, ZP, 21, SZKLO_M); T.lico(q, *sorted((s * LICO, s * TYL)), 0, SPOD - 2, ZP, MUSZLA); T.lico(q, *sorted((s * LICO, s * TYL)), 1, GRUNT, SPOD, CIEPLE)
        obroc(b, f, x=s * XH, kat=s * PI / 2); obroc(b, lambda q: T.lico(q, *sorted((s * -58, s * 54)), -POPZ, 15, 62, MUSZLA), kat=s * PI / 2)
        a, c = sorted((s * 59.5, s * XH)); n = 5; x = np.linspace(a, c, 2 * n + 1); v = [LICO - 3.8, -46.0, GRZB[0]]; K = [dach(x, 0 * x + w, a, (c - a) / n) for w in v]; K[0][:, 2] -= .5; tasma(b, K, np.array([[MUSZLA, MUSZLA], [MUSZLA, MUSZLA]] * n)); L = K[0] - A(0, 0, 1.6); tasma(b, [L, K[0]], MUSZLA)
        w = np.array([x[:-1], x[1:]]).T; Y = np.stack([np.column_stack([x, 0 * x + g + 2, 0 * x + ZP]), np.column_stack([x, 0 * x + g + 2, K[0][:, 2]])], 1); b.siec(Y[::2], SZKLO_M)
        for gg, kt in ((0, 0), (-8, PI)):
            def e(q, tyl=kt > 0):
                y0, y1 = (a, c) if not tyl else (-c, -a)
                for z0, z1, d, m in ((GRUNT, -11, 4, CIEPLE), (-11, -7.8, -2, MUSZLA), (-7.8, -.8, 0, TABLICA), (-.8, 1.4, -2.4, MUSZLA)): T.lico(q, y0, y1, g + d, z0, z1, m)
                if tyl: T.lico(q, y0, y1, g + 2, 1.4, 20, SZKLO_M); T.lico(q, y0, y1, g - 1, 20, 22, MUSZLA)
            obroc(b, e, g=gg, kat=kt)
    q = Bufor(); [lupina(q, m, 6) for m in (Muszla(0, 62, -22, 40, 33, -64, 48.5, 47, 6), Muszla(0, 62, 20, 38, 32, -30, 46, 41.5, 6), Muszla(0, 62, 10, 38, 28, 58, 47.5, 42, 6))]; b.wstaw(q, [(0, 0, 0, PI / 2)])
    def czolo(q, H=47.0):
        zl = np.array([GRUNT, 14.0]); t = np.linspace(0, PI, 9)
        def warga(e, dg): w = R0 + 10.5 * ((zs - zl) / (zs - GRUNT)) ** 1.9; L = np.column_stack([-(w + e), 0 * zl + g + dg, zl]); S = np.column_stack([-(R0 + e) * np.cos(t), g + dg - 5 * np.sin(t), zs + (H + e) * np.sin(t)]); P = L[::-1].copy(); P[:, 0] *= -1; return np.concatenate([L, S, P])
        q.siec(np.stack([warga(-.6, 0), warga(.6, -1), warga(4.6, 0), warga(4.8, 8)], 1), [LAMPA, MUSZLA, MUSZLA]); W = warga(-.4, 6)[1:-1]; o = A(0, g + 6, 22); W = np.concatenate([W, W[:1]]); q.tr(np.stack([np.broadcast_to(o, W[1:].shape), W[1:], W[:-1]], 1), SZKLO_M); E = warga(-1, 5)[2:-2]; o = A(0, g + 5, 28); v = _norm(np.cross(E - o, A(0, 1, 0))); q.kw(np.stack([o - v * .4, E - v * 1.9, E + v * 1.9, o + v * .4], 1), MUSZLA); X = 56.0
        for x, z0, z1, m in ((X, GRUNT, 4, MUSZLA), (X - 2, 4, 7, MUSZLA), (X - 4, 7, 19, TABLICA), (X - 5, 19, 22, MUSZLA)): T.lico(q, -x, x, g + 1, z0, z1, m)
        for c in (-28.5, 0, 28.5): q.wielokat([(c - 11, g + .6, GRUNT), (c + 11, g + .6, GRUNT), *[(c + 11 * np.cos(k), g + .6, -19 + 18 * np.sin(k)) for k in np.linspace(0, PI, 6)]], CIEPLE)
        kulka(q, 0, g + 4, MZ, MR, MACICA, 6, 4); k = np.arange(8) * PI / 4; q.wielokat(np.column_stack([8 * np.cos(k), 0 * k + g - 6.4, MZ + 8 * np.sin(k)]), MOSIADZ); q.wielokat(np.column_stack([6.6 * np.cos(k), 0 * k + g - 6.7, MZ + 6.6 * np.sin(k)]), TARCZA)
    czolo(b); obroc(b, lambda q: czolo(q, 42.0), g=-4)
    x, g0 = PWX, PWG; platek(b, x, g0 - 13.4, GRUNT, 117.0, 15.8, 6.0, 3.4, -1, 0, 2, 3.0); platek(b, x, g0 + 16.5, GRUNT, 214.0, 18.6, 17.0, 4.2, 1, 0, 2, -9.0); kulka(b, x, g0, PZ, PR, MACICA, 8, 4); k = np.arange(8) * PI / 4
    for kt in (0, PI / 2, -PI / 2): q = Bufor(); q.wielokat(np.column_stack([10.2 * np.cos(k), 0 * k - 9.8, 10.2 * np.sin(k)]), MOSIADZ); q.wielokat(np.column_stack([8.6 * np.cos(k), 0 * k - 10.1, 8.6 * np.sin(k)]), TARCZA); b.wstaw(q, [(x, g0, PZ, kt)])
    b.toczenie((x, g0, 0), [(2.4, 21), (2.4, 96), (9.5, 117)], MACICA, 5, gladko=False)
    for xx, gg, rx, rg in ((-256, 60, 26, 15), (256, 60, 26, 15), (-262, -22, 22, 12), (262, -14, 22, 12), (0, 86, 20, 8)): b.wielokat([(xx + rx * np.cos(v), gg + rg * np.sin(v), GRUNT + .5) for v in k], WODA)
    return b
