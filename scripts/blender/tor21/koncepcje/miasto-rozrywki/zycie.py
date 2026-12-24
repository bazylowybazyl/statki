# MIASTO ROZRYWKI · co stoi na wyspach, brzegach i stokach, marina, statki, zieleń, wodospady.
import math
import numpy as np
import baza
import przyroda as P
import palma
import teren
import uklad as U
import budowle as B
import wzory
import zapadlisko as Z
from siatki import *

PI = math.pi
def _r(*a): return np.random.default_rng([abs(int(q)) for q in a])
def rad(a): return np.radians(a)
def _na(x, g): return teren.h(x, g)


def _wzdluz(Q, skok, od=0.0, do=0.0):
    """Punkty co `skok` wzdłuż łamanej → (x, g, kierunek)."""
    Q = np.asarray(Q, float); d = np.concatenate([[0], np.linalg.norm(np.diff(Q, axis=0), axis=1).cumsum()]); s = np.arange(od, d[-1] - do, skok); x, g = (np.interp(s, d, Q[:, i]) for i in (0, 1)); e = 4.0
    tx, tg = (np.interp(s + e, d, Q[:, i]) - np.interp(s - e, d, Q[:, i]) for i in (0, 1)); return x, g, np.arctan2(tg, tx)


def lodz(i):
    """Łódź motorowa 26 / 44 / 70 m: kadłub z przekrojów, przeszklona nadbudówka, pokład z drewna, górny mostek; największa ma basen na rufie."""
    b = Bryla(); L = (26.0, 44.0, 70.0)[i]; n = 15; t = np.linspace(0, 1, n); x = (t - .5) * L; B = L * (.125, .108, .096)[i]; D = L * .062; w = B * np.clip(1 - np.clip((t - .42) / .58, 0, 1) ** 2.4, 0, 1) ** .85 * (.90 + .10 * np.sin(PI * np.clip(t * 1.6, 0, 1))); wz = 1 + .55 * t ** 2.2; drewno = (.42, .26, .13, 0.); W_ = [(.62, -.35, None), (.80, .16, (.045, .10, .12, 0.)), (.90, .32, PORC), (1.0, .86, PORC), (.985, 1.0, ZLOTO)]
    for z in (-1, 1): R = [np.column_stack([x + (t > .9) * (h * D * .9), z * w * k, h * D * np.where(h > 0, wz, 1)]) for k, h, _ in W_]; [b.pasmo(A, C_, c[2], False) for A, C_, c in zip(R, R[1:], W_[1:])]
    g = D * wz * .96; P_ = [np.column_stack([x + (t > .9) * D * .8, z * w * .97, g]) for z in (-1, 1)]; b.pasmo(P_[0][:6], P_[1][:6], drewno, False); b.pasmo(P_[0][5:], P_[1][5:], PORC, False); b.czworokaty([[(x[0], -w[0] * .8, 0), (x[0], w[0] * .8, 0), (x[0], w[0] * .98, D), (x[0], -w[0] * .98, D)]], PORC)
    def dom(a, c, sz, h0, wy, ile=9):                                          # obła nadbudówka: szkło, nad nim biały dach z okapem
        f = np.linspace(0, 1, ile); X = L * (a + (c - a) * f); S = B * sz * np.clip(1 - np.clip((f - .45) / .55, 0, 1) ** 2.2 * .72, .1, 1); r = lambda k, d, h: np.concatenate([np.column_stack([X * 1 + d * (f - .5), S * k, 0 * f + h]), np.column_stack([X * 1 + d * (f - .5), -S * k, 0 * f + h])[::-1]]); b.pasmo(r(1, 0, h0), r(.90, -L * .035, h0 + wy * .78), OKNA); b.pasmo(r(1.0, L * .015, h0 + wy * .76), r(1.02, L * .02, h0 + wy * .90), PORC); b.pasmo(r(1.02, L * .02, h0 + wy * .90), r(.88, -L * .01, h0 + wy), PORC); b.denko(r(.88, -L * .01, h0 + wy), PORC)
    h = D * 1.02; dom(-.30, .24, .80, h, L * .062); dom(-.22, .10, .58, h + L * .062, L * .048) if i else None; q = h + L * (.110 if i else .062); b.rura([(-L * .10, 0, q), (-L * .13, 0, q + L * .055)], [L * .008, L * .004], PORC, 6); b.pudlo(-L * .115, 0, q + L * .040, L * .012, L * .085, L * .008, PORC)
    if i == 2: b.pudlo(-L * .39, 0, h - .2, L * .085, B * 1.0, .5, PORC, BASEN)
    b.pasmo(np.column_stack([x[:6], -w[:6] * .99, g[:6] + .9]), np.column_stack([x[:6], -w[:6] * .99, g[:6] + 1.05]), ZLOTO, False); b.pasmo(np.column_stack([x[:6], w[:6] * .99, g[:6] + .9]), np.column_stack([x[:6], w[:6] * .99, g[:6] + 1.05]), ZLOTO, False); return b.wzor(f'łódź {i}')


def zaglowka():
    """Jacht żaglowy 30 m: smukły kadłub, wybrzuszony grot i fok, wanty."""
    b = Bryla(); t = np.linspace(0, 1, 9); x = -14 + 29 * t; w = 3.4 * np.sin(PI * np.clip(t * .82 + .16, 0, 1)) ** .7; R = [np.column_stack([x, z * w * k, 0 * t + h + .8 * t * (h > 0)]) for z in (-1, 1) for k, h in ((.45, -.6), (1, 2.2))]; b.pasmo(R[0], R[1], PORC, False); b.pasmo(R[2], R[3], PORC, False); b.pasmo(R[1], R[3], (.42, .26, .13, 0.), False); b.pudlo(-2, 0, 2.4, 9, 3.2, 1.5, PORC, PORC, 0, .8); b.rura([(3.2, 0, 2), (2.6, 0, 40)], [.28, .12], PORC, 5); b.rura([(3, 0, 4.4), (-12, 1.2, 4.2)], .18, ZLOTO, 4)
    for d0, d1, g, wys, wy in (((2.9, 0, 4.8), (-12, 1.2, 4.8), (2.6, 0, 39), 1, 2.2), ((14.2, 0, 3.4), (3.6, 1.4, 4.4), (2.9, 0, 34), 1, 1.8)):
        A, B, G_ = (np.array(q, float) for q in (d0, d1, g)); u, v = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 9), indexing='ij'); S = (A + (B - A) * u[..., None]) * (1 - v[..., None]) + G_ * v[..., None]; S[..., 1] += wy * np.sin(PI * u) * np.sin(PI * np.clip(v * .8 + .12, 0, 1)); b.czworokaty(np.stack([S[:-1, :-1], S[1:, :-1], S[1:, 1:], S[:-1, 1:]], 2).reshape(-1, 4, 3), (.85, .82, .76, 0))
    return b.wzor('żaglówka')


def kilwater():
    import bpy, materialy as M
    from wezly import W
    m, g = M.material('PN · kilwater')
    if g is not None: a = g.atrybut('m1'); p = g.swiat(); q = g.szum(p, 1 / 9, 3, .7); M.zakoncz(m, g, (.80, .85, .86), None, .7, 0, .2, przezr=1 - g.clamp((1 - a.x) * (g.smooth(.35, .95, g.abs(a.y)) * .9 + .25) * g.smooth(.30, .62, q + (1 - a.x) * .2)))
    n = 14; s = np.linspace(0, 1, n); u = np.linspace(-1, 1, 7); X = -8 - 190 * s[:, None] + 0 * u; Y = u * (3 + 17 * s[:, None]); V = np.stack([X, Y, 0 * X + .5], -1).reshape(-1, 3); A = np.stack([np.broadcast_to(s[:, None], X.shape), np.broadcast_to(u, X.shape), 0 * X], -1).reshape(-1, 3); i = np.arange(n * 7).reshape(n, 7); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[:-1, :-1], i[1:, 1:], i[1:, :-1]], -1).reshape(-1)
    return baza._ukryty('PN · kilwater', baza.siatka('kilwater', V, F, [('m1', 'FLOAT_VECTOR', A)], m, plaskie=False))


def statek(nazwa, daleko=True):
    """Model statku z zestawu toru jako wzór do instancji."""
    import statki
    o = statki.wczytaj(nazwa, daleko)
    if o.name not in baza._kolekcja('Wzory').objects: baza._kolekcja('Wzory').objects.link(o)
    return o


# ═══ Budowle ze wspólnego stylu ═══
WODNE = dict(lodzik=U.H_WODY + 4, zagiel=float(U.h_pietra(8)), stepka=U.PIETRA[2][1] + 14)
def jedyne():
    for n, x, g, k, s in U.JEDYNE: wzory.stawiaj(n, x, g, WODNE.get(n, _na(x, g)[0] if n not in ('manta', 'bukszpryt') else U.H_BULWARU), rad(k), s)


def na_palmie():
    W, B_ = palma.wille(); L = _r(4); print(f'  wille na liściach: {len(W)} (tarasy {int((W[:, 4] > 0).sum())}, końce liści {int((W[:, 4] == 0).sum())}, falochron {int((W[:, 4] < 0).sum())}), posesje: {len(B_)}', flush=True)
    for i in range(3): m = np.arange(len(W)) % 3 == i; wzory.stawiaj(f'lisc{i}', W[m, 0], W[m, 1], W[m, 2], W[m, 3], 1.0, drzewa=False)
    for i in range(3): q = B_[i::3]; instancje(f'PN posesje {i}', B.willa_bossa(i), q[:, 0], q[:, 1], q[:, 2], q[:, 3], .95)
    u = np.arange(-4020, -2400, 390.0); k = np.arange(len(u))
    for z in (-1, 1):
        x, g = U.osiowo(u + 95 * z, z * 78.0); w = (k * 2 + (z > 0)) % 3
        for i in range(3): m = w == i; wzory.stawiaj(f'fala{i}', x[m], g[m], U.H_BULWARU + 6, rad(U.OS) + (PI if z > 0 else 0), .62 + .12 * ((k[m] * 7) % 3) / 2, nazwa=f'Fala na pniu {z}{i}')
    for z in (-1, 1): u = np.concatenate([np.arange(U.poczatek_pnia(k) + 120, (U.poczatek_pnia(k + 1) if k < 8 else 2200) - 60, 150.0) for k in range(1, 9)]); x, g = U.osiowo(u, z * 72.0 + 0 * u); instancje(f'PN wydmy na pniu {z}', B.wydma(), x, g, U.h_grzbietu(u), rad(U.OS) + (PI if z > 0 else 0), np.stack([.40 + 0 * u, .55 + 0 * u, .34 + 0 * u], 1))
    for z, rr, sk in ((1, 34, .95),):                       # falochron: hotele „Wydma” z widokiem na kanał i na liście
        kk = np.concatenate([[q for q in np.arange(a + 5.5, b - 5, 6.0) + (z < 0) * 3 if abs(q - a - 23.5) > 3] for a, b in U.WYSPY_FALOCHRONU]); f = np.radians(kk); x, g = U.osiowo((U.R_FALOCHRONU + rr) * np.cos(f), (U.R_FALOCHRONU + rr) * np.sin(f)); instancje(f'PN falochron {z}', B.wydma(), x, g, _na(x, g) - .5, f + rad(U.OS) + PI / 2 + (PI if z > 0 else 0), np.stack([.82 + 0 * f, .62 + 0 * f, sk * L.uniform(.6, 1.15, len(f))], 1))
    f = np.radians(np.arange(28, 124, 4.6)); r = U.R_ZATOKI + 40; x, g = U.osiowo(r * np.cos(f), r * np.sin(f)); d = teren.lad(x, g); r = r + np.clip(88 - d, -150, 200); x, g = U.osiowo(r * np.cos(f), r * np.sin(f)); m = (teren.lad(x, g) > 60) & (g > 6300); instancje('PN wydmy zatoki', B.wydma(), x[m], g[m], _na(x, g)[m] - .5, (f + rad(U.OS) + PI / 2)[m], np.stack([.9 + 0 * f, .8 + 0 * f, L.uniform(.6, 1.2, len(f))], 1)[m])
    kk = np.array([c for a, b in U.WYSPY_FALOCHRONU for c in (a + 20.8, a + 23.5, a + 26.2)]); f = np.radians(kk); x, g = U.osiowo((U.R_FALOCHRONU + 28) * np.cos(f), (U.R_FALOCHRONU + 28) * np.sin(f))      # kępa wież stoi między hotelami, za rzędem willi
    for i in range(3): wzory.stawiaj(f'fala{(1, 3, 0)[i]}', x[i::3], g[i::3], _na(x[i::3], g[i::3]) - .5, f[i::3], .85, nazwa=f'Fala na falochronie {i}')


KASKADY = [(1900, 900, .95), (2750, 1500, .62), (7300, 700, .80), (10900, 1300, 1.05), (11750, 850, .66), (12500, 1650, .55), (21300, 1000, .85), (22200, 1600, .60), (27400, 850, 1.05), (28350, 1500, .70), (33900, 900, .75)]      # x, metry za brzegiem w głębi, skala
def wybrzeza():
    """Hotele nad laguną: przy brzegu w głębi kępy wież „Fala” i niskie „Wydmy”, wyżej na stokach „Kaskady”; na płyciznach domki „Krople”."""
    L = _r(12); wy = B.wydma()
    for x0, x1, zi in ((300, 12800, 1), (19600, 36400, 2)):
        x = np.arange(x0, x1, 300.0); x = x + L.uniform(-70, 70, len(x)); g = U.brzeg_gor(x) + 230 + L.uniform(-20, 60, len(x)); kt = PI + np.arctan(np.gradient(U.brzeg_gor(x), x)) + PI; m = (teren.lad(x, g) > 140) & (U.w_palmie(x, g) < -900); instancje(f'PN wydmy {zi}', wy, x[m], g[m], _na(x, g)[m] - 1, kt[m] , np.stack([.95 + 0 * x[m], 1 + 0 * x[m], L.uniform(.7, 1.25, m.sum())], 1))
        c = np.arange(x0 + 700, x1, 2350.0) + L.uniform(-300, 300, len(np.arange(x0 + 700, x1, 2350.0)))                     # kępy wież: po pięć, z przerwą na widok
        X = np.concatenate([q + np.array([-250, -110, 30, 170, 300]) for q in c]); G = U.brzeg_gor(X) + 480 + np.tile([60, -30, 90, 0, 120], len(c)); w = np.tile([0, 2, 3, 1, 0], len(c)); m = (teren.lad(X, G) > 200) & (U.w_palmie(X, G) < -900) & (np.min([np.hypot(X - a, G - U.brzeg_gor(a) - e) - 480 * s for a, e, s in KASKADY], 0) > 0)
        for i in range(4): q = m & (w == i); wzory.stawiaj(f'fala{i}', X[q], G[q], _na(X, G)[q] - 2, L.uniform(0, 6.28, q.sum()), 1.0, nazwa=f'Fala {zi}{i}')
    q = np.array(KASKADY); x = q[:, 0]; g = U.brzeg_gor(x) + q[:, 1]; hh = _na(x, g); m = hh > 30; wzory.stawiaj('kaskada', x[m], g[m], hh[m] - 24, L.normal(0, .25, m.sum()), q[m, 2], nazwa='Kaskada na stoku')      # nieregularne kępy, nie rząd
    x = np.concatenate([np.arange(17000, 19500, 330.0), np.arange(26400, 36800, 380.0)]); d = x - 27700; x = np.where(np.abs(d) < 660, 27700 + np.sign(d) * 660, x)[np.abs(d) > 480]; g = 0 * x + 118;      # przed operą „Grzywacz” i jej podłogą nic nie stoi
    instancje('PN wydmy kanału', wy, x, g, U.H_BULWARU + 2, PI, .85)
    X, G, K_ = [], [], []
    for (a, c), r, gr in U.ATOLE:
        for f in np.linspace(-1.5, 3.6, max(4, int(r / 62))): X.append(a + (r + gr + 95) * math.cos(f)); G.append(c + (r + gr + 95) * math.sin(f)); K_.append(f + PI / 2 + PI)
    for x0, x1 in ((900, 12000), (21000, 35800)):
        x = np.arange(x0, x1, 1250.0); X += list(x); G += list(U.brzeg_gor(x) - 150); K_ += list(np.arctan(np.gradient(U.brzeg_gor(x), x)))
    X, G, K_ = np.array(X), np.array(G), np.array(K_); m = (teren.lad(X, G) < -45) & (U.w_palmie(X, G) < -300)
    for i in range(2): q = m & (np.arange(len(X)) % 2 == i); wzory.stawiaj(f'krople{i}', X[q], G[q], U.H_WODY + 4, K_[q], 1.0)
    for i, z in enumerate((-1, 1)): instancje(f'PN bastion {i}', B.bastion(i), U.ZAPAD['x'] + z * (U.ZAPAD['a'] + 190), -300.0, 0.0, 0.0)
    b = Bryla(); x = np.arange(U.X_GROBLI[0], U.X_GROBLI[1] + 1, 40.0); x2 = np.arange(13500, 36800, 40.0)                                        # grobla: mur z linią światła, za którym woda stoi równo z krawędzią
    for q, g0 in ((x, U.G_GROBLI), (x2, 0.0)): o = np.ones(len(q)); [b.pasmo(np.stack([q, o * a + g0, o * c], 1), np.stack([q, o * d + g0, o * e], 1), k, False) for a, c, d, e, k in ((2, -60, 2, U.H_BULWARU + 1, OKNA), (2, U.H_BULWARU + 1, 14, U.H_BULWARU + 2, PORC), (2, U.H_BULWARU - 4, 1, U.H_BULWARU - 1.5, CIEPLE))]
    b.obiekt('PN grobla', plan=True)


def plaze():
    """Prawdziwe parasole, leżaki, stragany i ludzie na plaży kanałowej, przy Meduzie i na wyspie Perły; dalej rzędy parasoli rysuje materiał piasku."""
    L = _r(61); P_, K_ = [], []
    for x0, x1, g0, g1 in ((13700, 19400, 90, 900), (U.PERLA[0] - 420, U.PERLA[0] + 420, U.PERLA[1] - 360, U.PERLA[1] + 360)):
        X, G = np.meshgrid(np.arange(x0, x1, 62.0), np.arange(g0, g1, 38.0)); X, G = X.ravel(), G.ravel(); d, S = U.lad(X, G), U.piasek(X, G); m = (d > 34) & (d < S - 16) & (S > 60) & (L.random(len(X)) < .80); X, G = X[m], G[m]; e = 12.0; ax, ag = U.lad(X + e, G) - U.lad(X - e, G), U.lad(X, G + e) - U.lad(X, G - e); P_.append(np.stack([X, G], 1)); K_.append(np.arctan2(-ax, ag))      # +Y modułu ku wodzie
    X, G = np.concatenate(P_).T; k = np.concatenate(K_); import bryly_swiatel; m = ~bryly_swiatel.pod_podloga(X, G); X, G, k = X[m], G[m], k[m]; hh = U.wysokosc(X, G); w = L.integers(0, 6, len(X))
    for i, t in enumerate(((0, 3), (1,), (2, 4, 5))): m = np.isin(w, t); wzory.stawiaj(f'plaza{i}', X[m], G[m], hh[m] + .25, k[m], 1.0)
    x = np.arange(13900, 19300, 61.0); g = np.arange(70, 700, 3.0); GG, XX = np.meshgrid(g, x); d = U.lad(XX, GG) - U.piasek(XX, GG) - 13; j = np.argmax(d < 0, 1); ok = (d[:, 0] > 0) & (j > 0); gg = g[j]; kt = np.arctan(np.gradient(gg, x)) + PI; hh = U.wysokosc(x, gg)
    for i in range(2): m = ok & (np.arange(len(x)) % 2 == i); wzory.stawiaj(f'bulwar{i}', x[m], gg[m], hh[m] + .3, kt[m], 1.0)


# ═══ Marina i ruch ═══
def marina():
    L = _r(41); b = Bryla(); J = []
    for x in U.POMOSTY:
        b.pudlo(x, 1560, 6, 40, 1840, 14, KREM, PORC); b.pudlo(x, 1560, 20, 5, 1800, 1, CIEPLE, CIEPLE); b.toczona([(70, 6, KREM), (70, 24, CIEPLE), (71, 27, PORC), (52, 27, OKNA), (46, 60, ZLOTO), (8, 74, ZLOTO)], (x, 2490, 0), 30)
        for k in range(6):
            g = 830 + k * 268
            for z in (-1, 1):
                b.pudlo(x + z * 165, g + 134, 8, 290, 8, 9, KREM, PORC)
                if L.random() < .86: J.append((x + z * 262, g, 0 if z > 0 else PI))
    b.obiekt('PN pomosty', plan=True); J = np.array(J); instancje('PN jachty', statek('jacht'), J[:, 0], J[:, 1], U.H_WODY + 34, J[:, 2]); print(f'  marina: {len(J)} jachtów', flush=True)


def ruch():
    L = _r(42); D = [lodz(i) for i in range(3)]; n = 8200; X, G = L.uniform(-400, 36800, n), L.uniform(80, 7600, n); d = teren.lad(X, G); w0 = U.w_palmie(X, G) > 0; h = np.where(w0, _na(X, G), U.H_WODY); ok = (d < -34) & ~U.w_leju(X, G, 70) & (np.hypot(X - 3590, G - 1830) > 380); X, G, d, h, w0 = (q[ok] for q in (X, G, d, h, w0)); kr = L.uniform(0, 2 * PI, len(X)); k = np.arange(len(X)); w = L.random(len(X)); blisko = d > -150
    stoi = blisko & (w < np.where(w0, .5, .62)); plynie = ~blisko & (w < .042)
    for i in range(3): q = stoi & (k % 3 == i); instancje(f'PN łodzie {i}', D[i], X[q], G[q], h[q] - .6, kr[q], 1.15); q = plynie & (k % 3 == i); instancje(f'PN łodzie w ruchu {i}', D[i], X[q], G[q], h[q] - .4, kr[q], 1.3)
    q = plynie; instancje('PN kilwatery', kilwater(), X[q], G[q], h[q] + .3, kr[q], 1.0); zg = zaglowka()
    for i, (cx, cg, rx, rg, n) in enumerate(((2000, 3900, 900, 500, 70), (8300, 4600, 1000, 300, 60), (18900, 2500, 500, 900, 50), (28500, 3500, 1500, 700, 90))): f = L.uniform(0, 6.28, n); r = np.sqrt(L.random(n)); x, g = cx + rx * r * np.cos(f), cg + rg * r * np.sin(f); m = teren.lad(x, g) < -30; instancje(f'PN regaty {i}', zg, x[m], g[m], U.H_WODY - .5, .5 + L.normal(0, .15, m.sum()), 1.7)
    # Liniowce i jachty: przy Mancie, na podejściu i na redzie. Promy sznurami po czterech trasach.
    li, ja = statek('liniowiec'), statek('jacht'); mx, mg = 3350, 160; q = np.array([(mx - 200, -250, 60, PI / 2), (mx + 200, -250, 60, PI / 2), (mx + 880, -700, 330, 2.9), (mx - 2300, 1500, 470, -.35), (23800, 2300, 330, 2.9)]); instancje('PN liniowce', li, q[:, 0], q[:, 1], q[:, 2], q[:, 3])
    q = np.array([(mx, -210, 50, PI / 2), (mx - 400, -200, 50, PI / 2), (mx + 400, -200, 50, PI / 2), (1500, 2700, 48, .5), (2150, 2150, 160, .7), (19300, 3485, 265, rad(166)), (21620, 90, 262, rad(75)), (17900, 4050, 250, rad(134)), (28400, 3300, 48, .3), (24500, 2590, 262, rad(172))]); instancje('PN jachty w ruchu', ja, q[:, 0], q[:, 1], q[:, 2], q[:, 3]); T = []
    for (n_, Q, _, _), nn in zip(U.trasy()[:5], (9, 7, 9, 16, 17)): i = ((np.arange(nn) + .5) / nn * (len(Q) - 2)).astype(int); d = Q[i + 1] - Q[i]; T.append(np.column_stack([Q[i], np.arctan2(d[:, 1], d[:, 0])]))
    T = np.concatenate(T); instancje('PN promy', statek('kurier'), T[:, 0], T[:, 1], T[:, 2], T[:, 3], 1.5); s = Bryla(); s.rura(np.array([(-46, 0, 0), (-150, 0, 0), (-330, 0, 0)]), [3.2, 2.0, .3], (.55, .75, 1.0, .85), 5); instancje('PN smugi promów', s.wzor('smuga'), T[:, 0], T[:, 1], T[:, 2], T[:, 3])


# ═══ Woda ze ściany ═══
def wodospady():
    """Welon: rynna wysunięta 3 km spod dachu miasta zrzuca wodę 6 km w dół, na wzgórza za palmą; z nich dziesięć potoków schodzi do laguny i najwyższego basenu."""
    b = Bryla(); X = float(U.SZCZYT[0]) + 700; f = float(P.zgiecie(np.array([teren.S0 + X]))[0]); t = np.linspace(9000, P.SZER_TARASU, 900); gg, hh = P.przekroj(f, t); g, h = float(gg[-1]), float(hh[-1]); g0, h0 = 10560.0, h - 500; L = _r(13); W_ = []; sc = lambda q: float(np.interp(q, hh, gg))
    for z in (-1, 1):
        b.pudlo(X + z * 330, (g0 + g) / 2, h0 - 60, 56, g - g0 + 300, 150, PORC, KREM); b.rura(np.array([(X + z * 330, g0 + 300, h0 - 70), (X + z * 330, g0 + 1500, h0 - 760), (X + z * 330, sc(h0 - 2300) + 40, h0 - 2300)]), 42, PORC, 8); b.rura(np.array([(X + z * 330, g0 + 1500, h0 - 70), (X + z * 330, sc(h0 - 1500) + 40, h0 - 1500)]), 30, PORC, 8)
    for q in np.arange(g0 + 200, g - 100, 330.0): b.pudlo(X, q, h0 + 90, 716, 26, 14, PORC, KREM)
    b.pudlo(X, (g0 + g) / 2, h0 - 60, 620, g - g0 + 300, 60, KREM, BASEN); b.pudlo(X, g0 - 150, h0, 716, 26, 70, ZLOTO); b.pudlo(X, g0 - 166, h0 - 30, 716, 6, 16, CIEPLE); b.obiekt('PN rynna Welonu', plan=True); dno = float(_na(X, g0 - 170)[0]); mg = []
    for k in range(13): x = X + (k - 6) * 44 + L.uniform(-9, 9); s = np.linspace(0, 1, 40); W_.append(Z.wstega(np.column_stack([x + 0 * s, g0 - 172 - 90 * np.sqrt(s) + L.uniform(-9, 9), h0 - 6 - (h0 - dno) * s]), 30 + 34 * s, k, .92 - .10 * (k % 3) * .5))
    W2 = []; nr = 20
    for x0, sz in ((1900, 30), (5200, 40), (9000, 34), (11900, 44), (16100, 40), (17900, 60), (19600, 54), (22600, 40), (27300, 44), (31800, 36)):                                 # potoki ze wzgórz: spływają po gruncie, na progach spadają
        g = np.arange(10900, U.brzeg_gor(x0) - 40, -30.0); x = x0 + 130 * np.sin(g / 610 + x0) + 60 * np.sin(g / 230); hh = _na(x, g); m = (hh > teren.poklad(x, g) + 4) & (U.w_palmie(x, g) < 60); x, g, hh = x[m], g[m], hh[m]
        if len(x) > 12: hh = np.convolve(np.pad(hh, 2, 'edge'), np.ones(5) / 5, 'valid') + 5; W2.append(Z.wstega(np.column_stack([x, g, hh]), sz * .5, nr, .93, 26.0)); nr += 1; mg.append((P.na_scene(float(x[-1]), float(g[-1]), U.H_WODY + 30), 80))
    Z.woda_spada('PN Welon', W_); Z.woda_spada('PN potoki', W2); mg += [(P.na_scene(X + L.uniform(-300, 300), g0 - 200 + L.uniform(-80, 60), dno + L.uniform(20, 160)), L.uniform(110, 210)) for _ in range(9)]; Z.mgla(mg, .36)


def sciana():
    """Półki rezydencji na ścianie: ta sama rodzina co huby Klifu."""
    for i, (x, h) in enumerate(((4300, 3300), (9800, 4600), (13600, 3000), (21900, 3500), (26400, 2100), (1200, 2300))): f = float(P.zgiecie(np.array([teren.S0 + x]))[0]); t = np.linspace(9000, 18400, 900); g, hh = P.przekroj(f, t); j = int(np.abs(hh - h).argmin()); instancje(f'PN półka {i}', B.polka(i), x, g[j] - 330, h, 0.0, .9 + .2 * (i % 3) / 2)


# ═══ Zieleń ═══
PALMY = dict(palma=5, daktylowiec=3.2, bananowiec=.6, krzew=.7)
def zielen():
    L = _r(51)
    def rzuc(x, g, p, od=8.0, do=1e9, gat=PALMY, wys=15.0): d, s = teren.lad(x, g), teren.piasek(x, g); m = (d > s + od) & (d < do) & (L.random(len(x)) < p) & (U.w_palmie(x, g) <= 0); x, g = x[m], g[m]; wzory.sadz(x, g, _na(x, g) - .4, wys, gat, los=L)
    for v in (9, 27, 44): x = np.arange(-540, 6150, 15.0); wzory.sadz(x + L.uniform(-2, 2, len(x)), U.G_GROBLI + v + L.uniform(-2, 2, len(x)), U.H_BULWARU + 1, 15, PALMY, los=L)                              # grobla
    n = 60000; rzuc(L.uniform(13200, 37000, n), L.uniform(16, 640, n), .42, 34, gat=dict(palma=5, daktylowiec=3)); n = 26000; rzuc(L.uniform(-900, 3000, n), L.uniform(300, 8500, n), .5, do=700)
    n = 90000; x = L.uniform(-880, 37400, n); g = U.brzeg_gor(x) + L.uniform(20, 480, n); rzuc(x, g, .55); n = 9000; rzuc(L.uniform(23900, 26200, n), L.uniform(60, 1900, n), .5); n = 5000; rzuc(L.uniform(2550, 4150, n), L.uniform(360, 860, n), .5); f, r = L.uniform(0, 6.28, 2600), 385 * np.sqrt(L.random(2600)); rzuc(U.PERLA[0] + r * np.cos(f), U.PERLA[1] + r * np.sin(f), .55 * (r > 235))
    for (a, c), r, gr in U.ATOLE: f, q = L.uniform(0, 6.28, 2200), r + L.uniform(-gr * .5, gr * .5, 2200); rzuc(a + q * np.cos(f), c + q * np.sin(f), .75, -34)
    f = np.linspace(.02, PI - .02, 1500)
    for q in (1.011, 1.018, 1.060, 1.069): x, g = U.punkt_zapadu(q, f); m = (g > 30) & (teren.lad(x, g) > 5); wzory.sadz(x[m], g[m], _na(x, g)[m], 15, PALMY, los=L)
    # Palma: szpalery na liściach i pniu, ogrody między willami, kępy na półkach wodospadów, brzeg zatoki, falochron, wyspa szczytu.
    L = _r(52); u = np.arange(-4600, -2300, 12.0)
    for v in (-20, 20): x, g = U.osiowo(u, v + 0 * u); wzory.sadz(x, g, U.h_grzbietu(u), 14, PALMY, los=L)
    for i, s in U.LISCIE:
        S, N, r, t, dl = palma.os_liscia(i, s, 420); j = np.arange(10, 408, 2); pr = U.progi(i + 1) * dl; j = j[np.abs(t[j][:, None] * dl - pr[None]).min(1) > 30]
        for w in (U.NERW + 7, -U.NERW - 7, r[j] - 4, -r[j] + 5): q = S[j] + N[j] * np.broadcast_to(w, (len(j),))[:, None]; k = U.poziom_zatoki(i + 1, t[j]); wzory.sadz(q[:, 0], q[:, 1], np.where(k > 0, U.h_pietra(k), _na(q[:, 0], q[:, 1])) - .3, 12, PALMY, los=L)
        n = int(dl / 1.5); jj = L.integers(8, 415, n); w = L.uniform(-1, 1, n) * (r[jj] - 5); m = (np.abs(w) > U.NERW + 12) & (np.abs(t[jj][:, None] * dl - pr[None]).min(1) > 34); jj, w = jj[m], w[m]; q = S[jj] + N[jj] * w[:, None]; k = U.poziom_zatoki(i + 1, t[jj]); wzory.sadz(q[:, 0], q[:, 1], np.where(k > 0, U.h_pietra(k), _na(q[:, 0], q[:, 1])) - .3, 10, dict(palma=3, krzew=3, kwitnace=.8, bananowiec=1), los=L)
    u = np.arange(-2130, 2230, 13.0)
    for v in (-52, -36, 36, 52): x, g = U.osiowo(u, v + 0 * u); m = np.min(np.abs(u[:, None] - [U.poczatek_pnia(k) + 20 for k in range(1, 9)]), 1) > 34; wzory.sadz(x[m], g[m], U.h_grzbietu(u)[m], 14, PALMY, los=L)
    for l, N, top, nj, mok in palma.KEPY:                                      # kępy na półkach wodospadów
        c = 5.0 if nj == 8 else 10.0; n = len(l); k = np.convolve(L.random(n + 8), np.ones(9) / 9, 'valid') > .60; k = ~mok if nj == 8 else k
        for s in (1, -1):
            for d, z in ((2 + c * .5, 27), (4 + c * 1.5, 54)): m = k & (L.random(n) < .8); q = palma._xy(l[m], s) + palma._kier(N[m], s) * d; wzory.sadz(q[:, 0], q[:, 1], top - z, 11, dict(palma=3, krzew=3, bananowiec=1.5), los=L)
    n = 26000; f, r = np.radians(L.uniform(-40, 130, n)), U.R_ZATOKI + L.uniform(-150, 620, n); x, g = U.osiowo(r * np.cos(f), r * np.sin(f)); d = teren.lad(x, g); m = (d > 46) & (g > 5200) & (d < 700); wzory.sadz(x[m], g[m], _na(x[m], g[m]) - .4, 16, dict(palma=4, daktylowiec=2, pinia=1.5, bananowiec=1, kwitnace=.5), los=L)
    n = 15000; f, r = np.radians(L.uniform(-123, 123, n)), U.R_FALOCHRONU + L.uniform(-110, 110, n); x, g = U.osiowo(r * np.cos(f), r * np.sin(f)); m = U.palma_lad(x, g) > 24; wzory.sadz(x[m], g[m], _na(x[m], g[m]) - .4, 14, dict(palma=4, daktylowiec=2, pinia=1, kwitnace=.6, krzew=1.5), los=L)
    f, r = L.uniform(0, 6.28, 900), np.sqrt(L.random(900)); x, g = U.osiowo(U.U_SZCZYT + 222 * r * np.cos(f), 200 * r * np.sin(f)); m = np.hypot(222 * r * np.cos(f), 200 * r * np.sin(f)) > 190; wzory.sadz(x[m], g[m], float(U.h_pietra(8)), 14, PALMY, los=L)
    import bryly_swiatel
    for q in range(len(wzory.DRZEWA)): D = wzory.DRZEWA[q]; wzory.DRZEWA[q] = D[~bryly_swiatel.pod_podloga(D[:, 0], D[:, 1])]                    # podłogi świetlne zostają odsłonięte
    bryly_swiatel.zycie_podlog(); L = _r(53)
    # Dżungla na wzgórzach: kępy z zestawu przyrody, na wierzchu pojedyncze palmy i pinie z obrazków.
    kx, kg = np.meshgrid(np.arange(-880, 37500, 43.0), np.arange(4300, 11250, 39.0)); kx, kg = kx.ravel() + L.uniform(-18, 18, kx.size), kg.ravel() + L.uniform(-16, 16, kx.size); d = teren.lad(kx, kg); ok = (d > 330) & U.obszar(kx, kg) & (U.w_palmie(kx, kg) <= 0); kx, kg = kx[ok], kg[ok]; hh = _na(kx, kg); ok = hh > teren.poklad(kx, kg) + 2; kx, kg, hh = kx[ok], kg[ok], hh[ok]
    e = 18.0; ax, ag = (_na(kx + e, kg) - _na(kx - e, kg)) / (2 * e), (_na(kx, kg + e) - _na(kx, kg - e)) / (2 * e); nach = np.degrees(np.arctan(np.hypot(ax, ag))); ok = (nach < 58) & (L.random(len(kx)) < np.where(hh < 60, .62, .95)); kx, kg, hh, ax, ag, nach = (q[ok] for q in (kx, kg, hh, ax, ag, nach)); kl = np.array([0, 13, 25, 36]); sp = kl[np.abs(nach[:, None] - kl[None]).argmin(1)]; kat = np.where(sp == 0, L.uniform(0, 6.28, len(kx)), np.arctan2(-ag, -ax)); v = L.integers(0, 2, len(kx))
    for q in kl:
        for j in range(2):
            m = (sp == q) & (v == j)
            if m.any(): instancje(f'PN las {q}{j}', P.wzor_kepy('lisciasty', int(q), j, 27.0, 7.6, 2), kx[m], kg[m], hh[m], kat[m], L.uniform(.85, 1.35, m.sum()), np.stack([L.random(m.sum()), .8 + 0 * kx[m], 0 * kx[m]], 1))
    m = L.random(len(kx)) < .5; wzory.sadz(kx[m], kg[m], hh[m] + 2, 21, dict(palma=3, daktylowiec=1.5, pinia=1, bananowiec=1), los=L); print(f'  zieleń: {sum(map(len, wzory.DRZEWA))} drzew, {len(kx)} kęp na wzgórzach', flush=True)
