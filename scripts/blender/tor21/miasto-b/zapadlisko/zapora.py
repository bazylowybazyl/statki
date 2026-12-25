# ZAPADLISKO · zapora ze szkła: dwanaście modułów po ok. 430 m, każdy inny (promienie w toni, rafa, ławice, lewiatany). Podpora jak palma: pień i wachlarz
# dziewięciu żeber. U dołu cokół z arkadami i galerią pod morzem, u góry belka i wstęga ekranu na krawędzi korony.
# Budowa na prosto: X wzdłuż, Y na zewnątrz od lica (q = 0,978), Z = wysokość h; `miejsca.na_luk` kładzie to dokładnie na elipsie.
import math
import numpy as np
import miejsca as M
from detal import *
from siatka import S, PI, barwa, gladko, jedn, los, mieszaj, tafla

U = M.U
Q0, MODULOW = .978, 12
HG, HD, H0 = U.SZYBA[2], U.SZYBA[3], M.PIETRA[0][1]
_S = sorted(float(M.s_kata(Q0, a)) for a in U.SZYBA[:2]); DL = (_S[1] - _S[0]) / MODULOW
Y_TONI, Y_SZKLA, Y_COKOLU = 42.0, 13.0, -28.0
LEWIATANY = {1: (-60., -175., 300., 1), 4: (70., -265., 380., -1), 7: (20., -150., 250., 1), 11: (20., -215., 300., 1)}
EKRAN_H = (-4.0, 26.0)
def srodek_s(i): return _S[1] - (i + .5) * DL                                 # moduł 0 od strony kierunku lotu


def _ton(X, H, i):
    """Barwa toni (n, 4) w miejscu X (metry wzdłuż całej zapory) i na wysokości H."""
    t = np.clip((H - HD) / (HG - HD), 0, 1); m = lambda a, b, w: a + (b - a) * w[..., None]; k = m(np.array((.003, .050, .125)), np.array((.010, .235, .360)), gladko(.05, .55, t)); k = m(k, np.array((.055, .66, .70)), gladko(.45, .92, t)); k = m(k, np.array((.42, 1.05, .98)), gladko(.90, 1.0, t))
    sm = U.fbm(X / 88 + t * .9, X * 0 + 3.0, 3, 5); sm2 = U.fbm(X / 29 + t * 1.5, X * 0 + 7.0, 2, 9); k = k * (1 + gladko(.52, .72, sm) * gladko(.05, 1.0, t) * 1.0 + gladko(.60, .80, sm2) * gladko(.35, 1.0, t) * .35)[..., None] * (.85 + U.fbm(X / 160, t * 3, 3, 2) * .3)[..., None]
    return np.concatenate([np.clip(k * 1.10 / 1.89, 0, 1), np.full((*t.shape, 1), .85)], -1)


def _rafa(s, i, lod):
    """Dwa grzbiety rafy przed tonią, jasne kępy korali."""
    n = (46, 14, 5)[lod]; x = np.linspace(-DL / 2, DL / 2, n); gx = x - i * DL
    for y, wys, c, z in ((37.0, 105., (.004, .040, .062), 1), (29.0, 62., (.003, .024, .040), 2)):
        h = HD + 12 + wys * (.25 + 1.0 * U.fbm(gx / 150, x * 0 + z, 3, 12 + z)) * (.6 + .5 * U.fbm(gx / 24, x * 0, 2, 3 + z) if lod == 0 else .85); P = np.stack([np.column_stack([x, np.full(n, y), np.full(n, HD - 1)]), np.column_stack([x, np.full(n, y), h])]); L = los(i, z, 4); k = np.array(c)[None] * L.uniform(.7, 1.5, n)[:, None]; g = np.concatenate([np.stack([k * .7, k * 1.5]), np.full((2, n, 1), .85)], -1); s.plat(P, g, False, odwroc=False)
    if lod: return
    L = los(i, 7); m = 46; X = np.sort(L.uniform(-DL / 2 + 6, DL / 2 - 6, m)); h = HD + 4 + 62 * (.25 + U.fbm((X - i * DL) / 150, X * 0 + 2, 3, 14)) * .62; pal = np.array(((.30, .075, .085), (.30, .17, .045), (.06, .24, .22), (.20, .10, .24), (.05, .16, .17)))
    for x_, h_, c in zip(X, h, pal[L.integers(0, 5, m)]):                                        # korale: wachlarze i krzaki, u nasady ciemne
        n = int(L.integers(4, 7)); r = L.uniform(9, 22); f = np.linspace(.35, PI - .35, n) + L.uniform(-.1, .1, n); k0, k1 = (*(c * .10), .85), (*(c * .45), .85); y = 26 + L.uniform(-2, 3)
        T = [[(x_ - 1.4, y, h_ - 6), (x_ + 1.4, y, h_ - 6), (x_ + r * L.uniform(.6, 1.1) * math.cos(q), y - 1.5, h_ + r * L.uniform(.6, 1.1) * math.sin(q))] for q in f]; s.tr(T, np.broadcast_to(np.array([k0, k0, k1]), (n, 3, 4)))


def _lawica(s, i):
    L = los(i, 11)
    for q in range(2 if i % 3 else 1):
        n = 26; c = np.array([L.uniform(-140, 140), 33, L.uniform(-330, -120)]); f = L.normal(0, 1, (n, 3)) * (34, 3, 13) + c; z = 1 if L.random() < .5 else -1; a = L.uniform(4, 8, n)[:, None]; T = np.stack([f + a * (z, 0, 0), f + a * (-.4 * z, 0, .42), f + a * (-.4 * z, 0, -.42)], 1); T = T if z < 0 else T[:, [0, 2, 1]]; T2 = np.stack([f - a * (.2 * z, 0, 0), f + a * (-.95 * z, 0, .38), f + a * (-.95 * z, 0, -.38)], 1); T2 = T2 if z < 0 else T2[:, [0, 2, 1]]; k = (.30, .62, .62, .85); s.tr(T, k); s.tr(T2, barwa(k, .8))


def lewiatan(s, x, h, dl, zwrot, lod):
    """Sylwetka wieloryba w toni, rozjaśniona wodą, która go dzieli od szyby (czarna wyglądała jak naklejka): tułów, płetwa ogonowa i piersiowa, jaśniejszy brzuch."""
    n, m = ((22, 10), (9, 6), (5, 4))[lod]; t = np.linspace(-.5, .5, n); r = 27 * dl / 300 * np.clip(1 - np.abs(t * 1.75 + .12) ** 2.2, .02, 1) ** .8; P = np.column_stack([x + zwrot * t * -dl, 34 + 0 * t, h + 16 * np.sin(t * 5)]); f = np.arange(m) * 2 * PI / m; c1, c2 = np.array((.0080, .078, .112)), np.array((.040, .270, .315)); Q = np.stack([np.stack([P[:, 0], P[:, 1] + r * .55 * np.cos(q), P[:, 2] + r * np.sin(q)], 1) for q in f], 1); k = np.stack([np.tile(c2 if math.sin(q) < -.4 else c1 * (1.6 if math.sin(q) > .7 else 1), (n, 1)) for q in f], 1); s.plat(Q, np.concatenate([k, np.full((n, m, 1), .85)], -1), False, zamk_v=True, odwroc=zwrot > 0)
    e, b = P[-1], P[int(n * .42)]; d = -zwrot; K = (.0085, .084, .120, .85)
    for T in ([e - (d * dl * .05, 0, 0), e + (d * dl * .13, -4, 48 * dl / 300), e + (d * dl * .07, 0, 6)], [e - (d * dl * .05, 0, 0), e + (d * dl * .07, 0, 6), e + (d * dl * .12, -4, -26 * dl / 300)], [b, b + (d * dl * .10, -6, -4), b + (d * dl * .16, -12, -62 * dl / 300)]): T = np.array(T); w = np.cross(T[1] - T[0], T[2] - T[0]); s.tr([T if w[1] < 0 else T[::-1]], K)


def modul(i, lod=0):
    """Moduł zapory nr i (0 … 11) → (S w planie, siatka szkła, siatka ekranu)."""
    s = S(lod); a, b = -DL / 2, DL / 2; n, m = ((50, 24), (19, 9), (6, 5))[lod]; x = np.linspace(a, b, n); z = HD + (HG - HD) * (np.linspace(0, 1, m) ** .92 if lod == 0 else np.array(((0, .12, .28, .45, .60, .74, .86, .94, 1), (0, .35, .72, .93, 1))[lod - 1])); X, Z = np.meshgrid(x, z); s.plat(np.stack([X, np.full(X.shape, Y_TONI), Z], -1), _ton(X - i * DL, Z, i), False); _rafa(s, i, lod)
    if lod == 0: _lawica(s, i)
    if i in LEWIATANY: lewiatan(s, *LEWIATANY[i], lod)
    nx = (9, 5, 3)[lod]; xs = np.linspace(a, b, nx); pas = lambda y0, z0, y1, z1, k: s.plat(np.stack([np.column_stack([xs, np.full(nx, y1), np.full(nx, z1)]), np.column_stack([xs, np.full(nx, y0), np.full(nx, z0)])]), k, False, odwroc=True)      # od dołu do góry po licu, normalna ku przepaści
    # Cokół z arkadami, galeria pod morzem
    if lod == 0:
        arkady(s, np.column_stack([np.linspace(a, b, 40), np.full(40, Y_COKOLU)]), H0, 11.0, 8.0, 10.75, BIEL, SALA, 300 + i); pas(Y_COKOLU, H0 + 11, Y_COKOLU - 1.4, H0 + 12.4, BIEL); pas(Y_COKOLU - 1.4, H0 + 12.4, Y_COKOLU - 1.2, H0 + 15.5, BIEL); pas(Y_COKOLU - 1.2, H0 + 15.5, Y_COKOLU + 1.5, H0 + 16, KAMIEN)
        for k in range(3): pas(Y_COKOLU + 1.5, H0 + 16 + k * 13, Y_COKOLU + 1.5, H0 + 26 + k * 13, OKNA); pas(Y_COKOLU + 1.5, H0 + 26 + k * 13, Y_COKOLU - 1, H0 + 27 + k * 13, CICHA); pas(Y_COKOLU - 1, H0 + 27 + k * 13, Y_COKOLU - .6, H0 + 29 + k * 13, BIEL); pas(Y_COKOLU - .6, H0 + 29 + k * 13, Y_COKOLU + 1.5, H0 + 29.2 + k * 13, KAMIEN)
    else: pas(Y_COKOLU, H0, Y_COKOLU, H0 + 12, barwa(SALA, .7)); pas(Y_COKOLU, H0 + 12, Y_COKOLU, H0 + 16, BIEL); pas(Y_COKOLU + 1.5, H0 + 16, Y_COKOLU + 1.5, HD - 4, OKNA)
    pas(Y_COKOLU + 1.5, HD - 4.8, Y_COKOLU - 1.5, HD - 3.4, SPOD); pas(Y_COKOLU - 1.5, HD - 3.4, Y_COKOLU - 1.5, HD + 1.2, BIEL); pas(Y_COKOLU - 1.5, HD + 1.2, Y_COKOLU - .7, HD + 1.2, ZLOTO); pas(Y_COKOLU - .7, HD + 1.2, Y_COKOLU - .7, HD, BIEL) if lod == 0 else None; pas(Y_COKOLU - .7, HD, 10, HD, POSADZKA); pas(9.8, HD, 9.8, HD + 5, (.05, .62, .72, .85)); pas(9.8, HD + 5, Y_TONI, HD + 5, (.05, .28, .32, .85))
    # Szprosy: poziome rury i słupki
    for h in np.linspace(HD, HG, 6)[1:-1] if lod < 2 else (): s.rura(np.column_stack([np.linspace(a, b, (12, 4)[lod]), np.full((12, 4)[lod], Y_SZKLA - 2.0), np.full((12, 4)[lod], h)]), 1.9, BIEL, (5, 3)[lod])
    if lod == 0: s.pudla([(q, Y_SZKLA - 1.5, HD) for q in np.linspace(a, b, 11)[:-1] + DL / 20], [(1.7, 2.4, HG - HD)], BIEL, False, bez_boku=(2,))
    elif lod == 1: q = np.linspace(a, b, 11)[:-1] + DL / 20; o = np.full(10, Y_SZKLA - 2.4); s.cz(np.stack([np.column_stack([q + e, o, np.full(10, h)]) for e, h in ((-1.1, HD), (1.1, HD), (1.1, HG), (-1.1, HG))], 1), BIEL)
    # Palma: pień, głowica, dziewięć żeber
    hp = HD + 150; t = np.linspace(0, 1, (10, 4, 2)[lod]); k = (16, 7, 5)[lod]; s.rura(np.column_stack([0 * t, -9 + 6 * t, HD - 4 + (hp - HD + 24) * t]), 19 * (1 - t) ** 3 + 13.5 - 4.5 * t, BIEL, k)
    if lod == 0:
        s.toczona([(26, HD, KAMIEN), (26, HD + 3, BIEL), (22, HD + 4.5, BASEN), (20, HD + 4.6, None)], (0, -9, 0), 20)
        for h, r in ((HD + 46, 16.2), (HD + 104, 13.4), (hp + 2, 13.2)): s.toczona([(r, h, ZLOTO), (r + 1.2, h + 1, ZLOTO), (r + 1.2, h + 4, ZLOTO), (r, h + 5, None)], (0, -9 + 6 * (h - HD) / 174, 0), 14)
    nn = (13, 6, 3)[lod]
    for j in range(9):
        if lod == 2 and j % 2: continue
        q = (j - 4) / 4; t = np.linspace(0, 1, nn); P = np.column_stack([q * DL * .5 * t ** 1.12, -3 - 5 * np.sin(PI * t) + 8 * t, hp + (HG - hp) * (1 - (1 - t) ** (1.35 + .5 * (1 - abs(q))))]); s.rura(P, (7.0 - 3.8 * t) * (1.25 if lod == 2 else 1), BIEL if j % 2 == 0 else ZLOTO, (6, 4, 3)[lod])
        if lod == 0 and j % 2 == 0: s.rura(P + np.column_stack([0 * t, -(6.6 - 3.6 * t), 0 * t]), 1.0, CIEPLA if j == 4 else CICHA, 3)
    # Belka górna pod koroną: galeria okien, turkusowa listwa
    pas(9, HG - 2, 9, HG + 4, (.06, .66, .85, .85)); pas(9, HG + 4, -4, HG + 6, SPOD); pas(-4, HG + 6, -4, HG + 11, BIEL); pas(-2.5, HG + 11, -2.5, HG + 27, OKNA); pas(-2.5, HG + 27, -4, HG + 34, BIEL)
    # Wstęga ekranu na krawędzi korony
    yk = -45.0; e0, e1 = EKRAN_H; wolne = np.ones(1, bool)
    pas(yk + 14, e0 - 4.5, yk + 1.5, e0 - 5.2, SPOD); pas(yk + 1.5, e0 - 5.2, yk + 1.5, e0 - 1.8, CIEPLA); pas(yk + 1.5, e0 - 1.8, yk, e0 - 1.5, ZLOTO); pas(yk, e0 - 1.5, yk, e0, ZLOTO); pas(yk, e1, yk, e1 + 1.6, ZLOTO); pas(yk, e1 + 1.6, yk + 9, e1 + 2.2, BIEL)
    # Węgar na końcu szkła: bez niego między tonią a murem zostawała czarna szczelina
    if i in (0, MODULOW - 1):
        xk = a - 14 if i == 0 else b + 14; s.pudlo(xk, 9, H0, 30, 84, HG + 34 - H0, BIEL, KAMIEN)
        if lod < 2: s.pudlo(xk, -33.6, H0 + 24, 12, 1.4, HG - H0 - 40, OKNA, False); [s.pudlo(xk + q, -34, H0 + 14, 1.6, 1.6, HG - H0 - 14, CIEPLA if lod == 0 else barwa(CIEPLA, .8), False) for q in (-10, 10)]
        if lod == 0: [s.pudlo(xk, 9, h, 32, 87, 5, ZLOTO) for h in np.arange(H0 + 80, HG, 86.0)]
    def tlo(P, N): h = P[:, 2]; ku = np.clip(N[:, 1] * .7 + .3, 0, 1); g = gladko(HD, HG, h); e = (.20 + .55 * g)[:, None] * ku[:, None] * np.array(M.TON) * (h > HD - 30)[:, None]; d = (.62 * np.exp(-np.maximum(h - H0, 0) / 13) + np.where((h < HD - 2) & (N[:, 2] < -.3), .6, 0) + np.where((h < HD + 8) & (h > HD - 6) & (N[:, 2] > .7), .30, 0) + np.where(h > HG + 3, .30, 0) + .05)[:, None] * ZLOTY; return e + d
    swiec(s, [], tlo=tlo); f = M.na_luk(Q0, srodek_s(i)); s.odksztalc(f); xs2 = np.linspace(a, b, 11); y = np.full(11, Y_SZKLA); hs = np.linspace(HD, HG, 6)
    G = [f(np.column_stack([xs2, y, np.full(11, h)])) for h in hs]; Q = np.concatenate([np.stack([p[:-1], p[1:], q[1:], q[:-1]], 1) for p, q in zip(G, G[1:])]); szklo = tafla((.88, .95, .94, .474), Q)
    xe = np.linspace(a, b, 25); A, B_ = (f(np.column_stack([xe, np.full(25, yk - .15), np.full(25, h)])) for h in (e0, e1)); u = srodek_s(i) - xe - _S[0];      # U rośnie w stronę czytania: patrzący z przepaści ma większy kąt po prawej
    ek = tafla((.010, .045, .075, .81), np.stack([A[:-1], A[1:], B_[1:], B_[:-1]], 1), np.stack([np.stack([u[:-1], 0 * u[1:]], 1), np.stack([u[1:], 0 * u[1:]], 1), np.stack([u[1:], 0 * u[1:] + 1], 1), np.stack([u[:-1], 0 * u[1:] + 1], 1)], 1))
    kurt = np.abs(float(M.s_kata(Q0, M.A_KURTYNY)) - srodek_s(i)) < DL / 2 + 240      # ekran i jego rama kończą się przy przelewie Kurtyny
    if kurt: s = _przerwa(s); ek = _przerwa_siatki(ek)
    return s, szklo, ek


def _przerwa(s, pol=236.0):
    """Nad przelewem Kurtyny nie ma wstęgi ekranu ani belki: tnie wszystko powyżej h −8 na ±236 m."""
    d = lambda P: np.abs(M.od_kurtyny(P[:, 0], P[:, 1])) - pol; w = s.przytnij(lambda P: -12 - P[:, 2]); g = s.przytnij(lambda P: P[:, 2] + 12); w.dodaj(g.przytnij(d)); return w


def _przerwa_siatki(e, pol=236.0):
    p = e['poz'].reshape(-1, 3, 3); m = (np.abs(M.od_kurtyny(p[..., 0], p[..., 1])) > pol - 2).all(1); k = np.repeat(m, 3); return {a: (v[k] if v is not None else None) for a, v in e.items()} if m.any() else None
