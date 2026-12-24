# MIASTO ROZRYWKI · co stoi na wyspach i brzegach, zieleń, marina, ruch na wodzie i w powietrzu, Welon.
import math
import numpy as np
import baza
import przyroda as P
import trasa
import teren
import uklad as U
import budowle as B
from siatki import *

PI = math.pi
def _r(*a): return np.random.default_rng([abs(int(q)) for q in a])
def rad(a): return a * PI / 180


def _wzdluz(Q, skok, od=0.0, do=0.0):
    """Punkty co `skok` wzdłuż łamanej → (x, g, kierunek)."""
    Q = np.asarray(Q, float); d = np.concatenate([[0], np.linalg.norm(np.diff(Q, axis=0), axis=1).cumsum()]); s = np.arange(od, d[-1] - do, skok); x, g = (np.interp(s, d, Q[:, i]) for i in (0, 1)); e = 4.0
    tx, tg = (np.interp(s + e, d, Q[:, i]) - np.interp(s - e, d, Q[:, i]) for i in (0, 1)); return x, g, np.arctan2(tg, tx)


def _stawiaj(nazwa, wzor, x, g, kat=0.0, skala=1.0, dh=0.0):
    x, g = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(g, float)); return instancje('MR ' + nazwa, wzor, x, g, teren.h(x, g) + dh, kat, skala)


# ═══ Palma ═══
def palma():
    L = _r(21); wille, bossy = [], []
    for i, s in U.LISCIE:
        Q, r = U.lisc(i, s, 40); x, g, k = _wzdluz(Q, 62, 170, 130)
        for z in (-1, 1):
            w = np.interp(np.linspace(0, 1, len(x)), np.linspace(0, 1, 40), r) - 58; m = w > 16; wille.append(np.stack([x - z * np.sin(k) * w, g + z * np.cos(k) * w, k + (0 if z < 0 else PI), 1.05 + 0 * x], 1)[m])
        e, f = Q[-1], Q[-4]; t = math.atan2(*(e - f)[::-1]); bossy.append((e[0] - 6 * math.cos(t), e[1] - 6 * math.sin(t), t, 1.0))
    wille = np.concatenate(wille); W = [B.willa(i) for i in range(5)]
    for i, w in enumerate(W): q = wille[i::5]; _stawiaj(f'wille {i}', w, q[:, 0], q[:, 1], q[:, 2], q[:, 3])
    bossy = np.array(bossy)
    for i in range(3): q = bossy[i::3]; _stawiaj(f'posesje {i}', B.willa_bossa(i), q[:, 0], q[:, 1], q[:, 2], 1.0)
    # Pień: dwie pierzeje hoteli, malejące ku liściom.
    for i in range(3):
        u = np.arange(-2700 + i * 165, -820, 495.0); w = B.wieza(i)
        for z in (-1, 1): x, g = U.osiowo(u, z * 98.0 + 0 * u); _stawiaj(f'pień {i}{z}', w, x, g, rad(42) + (PI if z > 0 else 0), np.stack([1 + 0 * u, 1 + 0 * u, 1.18 - .42 * (u + 2700) / 1880 + .10 * np.sin(u)], 1))
    x, g = U.osiowo([-520, -180, 160, 500, 840, 1150], [0] * 6); _stawiaj('grzbiet', B.wieza(2), x, g, rad(42), np.linspace(.62, .42, 6))
    ax, ag = U.osiowo(2930, 0); _stawiaj('Arka', B.arka(), ax, ag, rad(132), 1.0)
    # Falochron: hotele-fale z plażą od środka; od zewnątrz tajne doki.
    fx, dok = [], []
    for a, c in U.FALOCHRON:
        q = np.array([k for k in np.arange(a + 4.2, c - 3, 6.6) if abs(k) > 10]); kk = np.radians(q); x, g = U.osiowo(80 + (U.R_FALOCHRONU - 6) * np.cos(kk), (U.R_FALOCHRONU - 6) * np.sin(kk)); fx.append(np.stack([x, g, kk + rad(42) + PI / 2, .82 + .30 * L.random(len(q))], 1)); dok.append(q[::2] + 3.3)
    q = np.concatenate(fx); _stawiaj('falochron', B.fala(), q[:, 0], q[:, 1], q[:, 2], np.stack([.86 + 0 * q[:, 3], 1 + 0 * q[:, 3], q[:, 3]], 1)); kk = np.radians(np.concatenate(dok)); r = U.R_FALOCHRONU + 104; x, g = U.osiowo(80 + r * np.cos(kk), r * np.sin(kk))
    instancje('MR tajne doki', tajny_dok(), x, g, U.H_WODY - 1, kk + rad(42) + PI / 2)


def tajny_dok():
    """Brama w murze falochronu: od strony gór, gdzie nikt nie patrzy; czerwone światło tuż nad wodą."""
    b = Bryla(); b.pudlo(0, 0, 0, 130, 44, 26, BETON, GRAFIT); b.pudlo(0, 22.6, 0, 84, 1.0, 19, SMOLA, SMOLA); b.pudlo(0, 23.4, 1.5, 72, .6, 1.4, CZERWONY, CZERWONY); b.pudlo(0, 23.4, 19, 88, 2, 2, barwa(CZERWONY, .5), RDZA)
    for z in (-1, 1): b.pudlo(z * 48, 44, 0, 8, 46, 7, RDZA2, BETON); b.pudlo(z * 48, 62, 7, 2, 2, 9, STAL, POMAR)
    return b.wzor('tajny dok')


# ═══ Brzegi ═══
def brzegi():
    k = np.array(U.KIELICHY); _stawiaj('kielichy', B.kielich(), k[:, 0], k[:, 1], [.3, 1.2, 2.2], k[:, 2] / 620, 0)
    z = np.array(U.HOTELE_ZAGLE); w = B.zagiel(); _stawiaj('żagle', w, z[:, 0], z[:, 1], z[:, 2], [.92, 1.06, 1.0, .88])
    # Wybrzeże modułowe za Milą: te same modele w innym rytmie, na obu brzegach zatoki.
    _stawiaj('żagle dalej', w, [27100, 28000, 28900, 33800, 34700], [360] * 5, 0.0, [.8, 1.0, .8, .9, 1.05]); _stawiaj('kielichy dalej', B.kielich(), [31100, 31650, 36300, 25900], [1650, 1800, 420, 3560], 0.0, [1.0, .72, .9, .8])
    b = B.bungalow(); Q = []
    for (a, c), r, gr in U.ATOLE: f = np.arange(-1.7, 4.0, 30 / r); q = r - gr - 18; Q.append(np.stack([a + q * np.cos(f), c + q * np.sin(f), f], 1)); q = r + gr + 26; Q.append(np.stack([a + q * np.cos(f), c + q * np.sin(f), f], 1))
    Q = np.concatenate(Q); instancje('MR bungalowy', b, Q[:, 0], Q[:, 1], U.H_WODY, Q[:, 2])
    # Kasyna na koronie zapory: przodem do morza, tyłem nad przepaścią.
    for i, (a, rodz, wys) in enumerate(U.KASYNA):
        q = 1 + (U.ZAPORA * .52) / 3500; x, g = U.punkt_zapadu(q + .012, rad(a)); n = np.array([math.cos(rad(a)) / U.ZAPAD['a'], math.sin(rad(a)) / U.ZAPAD['b']]); _stawiaj(f'kasyno {i} {rodz}', _wz(rodz), x, g, math.atan2(n[1], n[0]) + PI / 2 + PI, wys / 100)
    x, g, h = U.WACHLARZ; _stawiaj('Wachlarz', B.wachlarz(), x, g, rad(-80), h / 980)
    x = np.arange(-300, 20300, 330.0); x = x + 60 * np.sin(x); g = U.brzeg_gor(x) + 210 + 60 * np.sin(x / 390); kt = PI + np.arctan(np.gradient(U.brzeg_gor(x), x)); q = np.arange(len(x)) % 5; m = q < 3; _stawiaj('hotele pod wzgórzami', B.fala(), x[m], g[m], kt[m], 1.05); m = q == 3; _stawiaj('wieże pod wzgórzami', B.wieza(0), x[m], g[m], kt[m], 1.15)
    x = np.arange(200, 20000, 415.0); g = U.brzeg_gor(x) + 760 + 330 * np.sin(x / 610); _stawiaj('pensjonaty na zboczach', B.fala(), x, g, PI, np.stack([.62 + 0 * x, .9 + 0 * x, .55 + 0 * x], 1), -6)
    x = np.array([-500., 240, 980, 1720]); _stawiaj('hotele wjazdowe', B.zagiel(), x[:2], [2350, 3300], [.1, .3], [.75, .95]); x = np.arange(-820, 2150, 210.0)
    for i in range(3): _stawiaj(f'wjazd {i}', B.wieza(i), x[i::3], 980 + 420 * np.sin(x[i::3] / 300) + 700 * i, .2, .9)
    (cx, cg), a, c, kk = U.CYPEL; _stawiaj('Muszla', B.muszla(), cx - 1160, cg - 90, rad(90), .95); _stawiaj('Arena', B.arena(), cx + 1000, cg + 30, kk, .95)
    kolejka(cx - 520, cg); wstega(); bastiony()


_WZ = {}
def _wz(r):
    if r not in _WZ: _WZ[r] = B.kasyno(r)
    return _WZ[r]


def bastiony():
    for i, z in enumerate((-1, 1)): instancje(f'MR bastion {i}', B.bastion(i), U.ZAPAD['x'] + z * (U.ZAPAD['a'] + 190), -300.0, 0.0, 0.0)


def kolejka(x0, g0):
    """Serpentyna: kolejka górska 1,9 km z trzema pętlami, rysuje się cienką linią nad cyplem."""
    b = Bryla(); t = np.linspace(0, 1, 420); f = 2 * PI * t; x = x0 + 520 + 620 * np.cos(f) + 40 * np.cos(5 * f); g = g0 + 150 * np.sin(f) + 40 * np.sin(3 * f); h = 60 + 70 * (1 + np.sin(3 * f + .6)) + 40 * np.sin(7 * f)
    for c in (.12, .38, .72): e = np.exp(-((t - c) / .018) ** 2); q = np.clip((t - c + .035) / .07, 0, 1) * 2 * PI; h = h + e * 0 + 62 * (1 - np.cos(q)) * ((t > c - .035) & (t < c + .035)); x = x + 46 * np.sin(q) * ((t > c - .035) & (t < c + .035))
    S = np.stack([x, g, U.H_WODY + 14 + np.maximum(h, 14)], 1); b.rura(S, 4.6, (.70, .10, .05, 0), 5); b.rura(S - (0, 0, 13), 4.2, PORC, 5); m = np.arange(0, 420, 9); b.pudla(np.column_stack([S[m, :2], np.full(len(m), U.H_WODY + 10)]), np.column_stack([np.full((len(m), 2), 5.0), S[m, 2] - U.H_WODY - 22]), PORC); b.obiekt('MR Serpentyna', plan=True)


def wstega():
    """Wstęga: 7,3 km ekranu wzdłuż kanału, dach promenady. Jedna falująca tafla, nie rząd tablic."""
    import bpy, warsztat as w
    b = Bryla(); x = np.linspace(13500, 20800, 366); L = _r(5); g0 = 70 + 22 * np.sin(x / 390); h = 14 + 40 + 10 * np.sin(x / 610 + 1); kon = 22 + 46 * U.gladko(13500, 14300, x) * (1 - U.gladko(20000, 20800, x)); A, C = np.stack([x, g0, h], 1), np.stack([x, g0 - 26, h + kon], 1)
    k = ciag(365, 5, 12, 26); b.pasmo(A, C, k, False); b.pasmo(C, C + (0, 8, 3), ZLOTO, False); D_ = C + (0, 96, -8); b.pasmo(C + (0, 8, 3), D_, KREM, False); b.pasmo(D_, D_ - (0, 0, 9), CIEPLE, False); b.pasmo(A - (0, 0, 3), A, CIEPLE, False); b.pasmo(A, A + (0, 9, 0), PORC, False)
    m = np.arange(3, 366, 6); b.pudla(np.stack([x[m], g0[m] + 24, np.full(len(m), 14.)], 1), np.stack([np.full(len(m), 7.), np.full(len(m), 7.), h[m] + kon[m] * .8 - 14], 1), PORC); b.obiekt('MR Wstęga', plan=True)
    for i, (xx, t) in enumerate(((14450, 'REJSY I PROMY'), (15250, 'KASYNO POKER'), (16050, 'WITAJ NA LAGUNIE'), (16850, 'NOC BEZ KONCA'), (17650, 'KOLO FORTUNY'), (18450, 'HOTEL ARKA'), (19250, 'MARINA ZERO'))):
        w.napis(t, 0, 0, 0, 40, w.enamel); o = w.czesc('Napis ' + t); baza._kolekcja('Wzory').objects.link(o); j = int(np.abs(x - xx).argmin()); instancje(f'MR napis {i}', o, xx, g0[j] - 17, h[j] + kon[j] * .5, 0.0)


def mila():
    """Złota Mila za laguną: gęsty pas wież z istniejących modeli gry i kasyn, przecięty zielonym bulwarem."""
    L = _r(33); X, G = np.meshgrid(np.arange(21050, 25100, 178.0), np.arange(330, 3700, 172.0)); X, G = X.ravel() + L.uniform(-26, 26, X.size), G.ravel() + L.uniform(-22, 22, G.size); ok = (L.random(len(X)) < .62) & (np.hypot(X - U.WACHLARZ[0], (G - U.WACHLARZ[1]) * .9) > 560) & (np.abs(G - 2380) > 95) & (np.abs(X - 23150) > 100) & (U.lad(X, G) > 60); X, G = X[ok], G[ok]; w = L.integers(0, 12, len(X)); los = L.random(len(X))
    wys = .55 + .75 * np.exp(-((X - 22600) / 1700) ** 2 - ((G - 1400) / 1500) ** 2)
    for i in range(12): m = (w == i) & (los < .45); _stawiaj(f'Mila {i}', baza._wzor(f'Wieza-{i}'), X[m], G[m], L.choice((0, PI / 2, .12), m.sum()), np.stack([1.15 + 0 * X[m], 1.15 + 0 * X[m], wys[m]], 1)); m = (w == i) & (los >= .45); _stawiaj(f'Mila kwartał {i}', baza._wzor(f'Pierzeja-{i % 6}'), X[m], G[m], L.choice((0, PI / 2), m.sum()), np.stack([1.5 + 0 * X[m], 1.8 + 0 * X[m], .7 + .5 * wys[m]], 1))
    q = np.array([(23100, 900, 300), (24300, 1700, 420), (23900, 3000, 260), (21300, 3150, 330), (24650, 620, 360)])
    for (x, g, h), r in zip(q, ('ruletka', 'pagoda', 'korona', 'rubin', 'spirala')): _stawiaj('Mila ' + r, _wz(r), x, g, .1, h / 100)
    x = np.arange(25600, 37200, 260.0); x = x + L.uniform(-50, 50, len(x)); fa = B.fala(); _stawiaj('fale kanału', fa, x, 300 + 0 * x, 0.0, .9); w2 = B.wieza(1)
    x = np.arange(25500, 37300, 210.0); g = 3560 + 160 * np.sin(x / 500); m = U.lad(x, g) > 90; _stawiaj('fale zatoki', w2, x[m], g[m], PI, L.uniform(.7, 1.3, m.sum()))


# ═══ Ściana i Welon ═══
def sciana():
    for i, (x, h) in enumerate(((13200, 3300), (15900, 1900), (17000, 4700), (20600, 2600), (22400, 4200), (25800, 2500))):
        f = float(P.zgiecie(np.array([teren.S0 + x]))[0]); t = np.linspace(9000, 18400, 900); g, hh = P.przekroj(f, t); j = int(np.abs(hh - h).argmin()); instancje(f'MR półka {i}', B.polka(i), x, g[j] - 330, h, 0.0, .9 + .2 * (i % 3) / 2)


def welon():
    """Welon: rynna wysunięta 1,3 km przed dach miasta zrzuca wodę 7 km w dół, na wzgórza, i zasila lagunę."""
    import bpy
    b = Bryla(); X = U.WELON_X
    for z in (-1, 1): b.pudlo(X + z * 390, 11400, 7900, 60, 1560, 150, PORC, KREM); b.rura(np.array([(X + z * 390, 10680, 7880), (X + z * 390, 11300, 7300), (X + z * 390, 12700, 6300)]), 34, PORC, 8)
    b.pudlo(X, 11400, 7900, 740, 1560, 60, KREM, BASEN); b.pudlo(X, 10630, 7960, 840, 26, 70, ZLOTO); b.pudlo(X, 10614, 7930, 840, 6, 16, CIEPLE); b.obiekt('MR rynna Welonu', plan=True)
    V, F, A, o = [], [], [], 0; L = _r(13)
    for nr in range(26):
        gl = nr < 14; x0 = U.WELON_X + (L.uniform(-300, 300) if gl else (-6200, -4300, -2500, 2100, 3300, 4600)[nr % 6] + L.uniform(-60, 60)); f = float(P.zgiecie(np.array([teren.S0 + x0]))[0]); t = np.array([P.SZER_TARASU]); g, h = (float(q[0]) for q in P.przekroj(f, t)); ok = 3030 * max(0, (f - .43) / .57) ** 2; g0 = 10640.0; h0 = 7990.0
        if not gl: g0 = g0 + 400; h0 = L.uniform(1500, 3600); fi, hh = P.przekroj(f, np.linspace(9500, 18400, 600)); g0 = float(fi[np.abs(hh - h0).argmin()]) - 60
        dno = float(teren.h(np.array([x0]), np.array([min(g0, 11200)]))[0]); s = np.linspace(0, h0 - dno, 90); w0 = L.uniform(34, 80) if gl else L.uniform(26, 46); w = w0 * (1 + 1.5 * s / max(1, s[-1])); u = np.linspace(-1, 1, 5); dy = L.uniform(-46, 46) if gl else 0
        X = x0 + u[None] * w[:, None]; G = np.full(X.shape, g0 + dy) - 60 * (s / s[-1])[:, None] ** .5 * (1 if gl else 0); H = np.broadcast_to((h0 - s)[:, None], X.shape); V.append(np.stack([X, G, H], -1).reshape(-1, 3)); A.append(np.stack([np.broadcast_to(u, X.shape), np.broadcast_to(s[:, None], X.shape), nr * 2 + .92 - .42 * np.broadcast_to((s / s[-1])[:, None], X.shape)], -1).reshape(-1, 3)); i = np.arange(X.size).reshape(X.shape) + o; o += X.size
        F.append(np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[:-1, :-1], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 3))
    V = np.concatenate(V); me = baza.siatka('MR Welon', P.na_scene(V[:, 0], V[:, 1], V[:, 2]), np.concatenate(F).ravel(), [('m1', 'FLOAT_VECTOR', np.concatenate(A))], P.material_wodospadu(False), plaskie=False); kol().objects.link(bpy.data.objects.new('MR Welon', me))


# ═══ Marina i ruch ═══
def lodz(i):
    b = Bryla(); s = (26, 44, 70)[i]; b.slup(np.array([(-.5, -.13), (.18, -.14), (.5, 0), (.18, .14), (-.5, .13)]) * s, 0, s * .075, PORC, KREM); b.pudlo(-s * .08, 0, s * .075, s * .42, s * .17, s * .07, OKNA, PORC, 0, .86); b.pudlo(-s * .12, 0, s * .145, s * .22, s * .13, s * .05, PORC, PORC, 0, .8); return b.wzor(f'łódź {i}')


def zaglowka(): b = Bryla(); b.slup(np.array([(-13, -3), (6, -3), (15, 0), (6, 3), (-13, 3)]), 0, 2.4, PORC, KREM); b.trojkaty([[(-12, 0, 4), (3, 0, 4), (3, 0, 38)], [(4, 0, 4), (14, 0, 3), (4, 0, 33)]], (.85, .82, .76, 0)); return b.wzor('żaglówka')


def kilwater():
    import bpy, materialy as M
    from wezly import W
    m, g = M.material('MR · kilwater')
    if g is not None: a = g.atrybut('m1'); p = g.swiat(); q = g.szum(p, 1 / 9, 3, .7); M.zakoncz(m, g, (.80, .85, .86), None, .7, 0, .2, przezr=1 - g.clamp((1 - a.x) * (g.smooth(.35, .95, g.abs(a.y)) * .9 + .25) * g.smooth(.30, .62, q + (1 - a.x) * .2)))
    n = 14; s = np.linspace(0, 1, n); u = np.linspace(-1, 1, 7); X = -8 - 190 * s[:, None] + 0 * u; Y = u * (3 + 17 * s[:, None]); V = np.stack([X, Y, 0 * X + .5], -1).reshape(-1, 3); A = np.stack([np.broadcast_to(s[:, None], X.shape), np.broadcast_to(u, X.shape), 0 * X], -1).reshape(-1, 3); i = np.arange(n * 7).reshape(n, 7); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[:-1, :-1], i[1:, 1:], i[1:, :-1]], -1).reshape(-1)
    return baza._ukryty('MR · kilwater', baza.siatka('kilwater', V, F, [('m1', 'FLOAT_VECTOR', A)], m, plaskie=False))


def statek(nazwa, daleko=True):
    """Model statku z zestawu toru jako wzór do instancji."""
    import statki
    o = statki.wczytaj(nazwa, daleko)
    if o.name not in baza._kolekcja('Wzory').objects: baza._kolekcja('Wzory').objects.link(o)
    return o


def ruch():
    L = _r(41); b = Bryla(); m = U.MARINA; J = []
    for x in U.POMOSTY:                                                                      # marina: trzy pomosty, przy każdym jachty po 437 m
        b.pudlo(x, 1560, 6, 44, 1840, 16, KREM, PORC); b.pudlo(x, 1560, 22, 5, 1800, 1, CIEPLE, CIEPLE); b.toczona([(70, 6, KREM), (70, 24, CIEPLE), (71, 27, PORC), (52, 27, OKNA), (46, 74, ZLOTO), (8, 92, ZLOTO)], (x, 640, 0), 30)
        for k in range(6):
            g = 830 + k * 268
            for z in (-1, 1):
                b.pudlo(x + z * 165, g + 134, 8, 290, 9, 11, KREM, PORC)
                if L.random() < .86: J.append((x + z * 262, g, 0 if z > 0 else PI))
    b.obiekt('MR pomosty', plan=True); J = np.array(J); instancje('MR jachty', statek('jacht'), J[:, 0], J[:, 1], U.H_WODY + 34, J[:, 2]); D = [lodz(i) for i in range(3)]
    # Małe łodzie: przy pomostach, w lagunie z kilwaterem, przy posesjach.
    X, G = L.uniform(2600, 20300, 5200), L.uniform(700, 7500, 5200); d = U.lad(X, G); ok = d < -70; X, G, d = X[ok], G[ok], d[ok]; kr = L.uniform(0, 2 * PI, len(X)); n = np.arange(len(X)); blisko = d > -190; w = L.random(len(X))
    stoi = blisko & (w < .75); plynie = ~blisko & (w < .055)
    for i in range(3): q = stoi & (n % 3 == i); instancje(f'MR łodzie {i}', D[i], X[q], G[q], U.H_WODY - .6, kr[q]); q = plynie & (n % 3 == i); instancje(f'MR łodzie w ruchu {i}', D[i], X[q], G[q], U.H_WODY - .4, kr[q])
    q = plynie; instancje('MR kilwatery', kilwater(), X[q], G[q], U.H_WODY + .3, kr[q], 1.0)
    f = L.uniform(0, 6.28, 90); r = 420 * np.sqrt(L.random(90)); instancje('MR regaty', zaglowka(), 7700 + 2.0 * r * np.cos(f), 4550 + r * np.sin(f), U.H_WODY - .5, .5 + L.normal(0, .15, 90), 1.6)
    # Powietrze: dwa liniowce przy Przystani, prom za promem nad mostem i do mariny, jachty na kołach nad laguną.
    px, pg = U.PRZYSTAN; li = statek('liniowiec'); instancje('MR liniowce', li, [px - 600, px + 170, 14800, 11100], [pg + 260, pg + 640, 1700, 5900], [80, 80, 420, 820], [rad(42), rad(42), rad(-164), rad(42)])
    T = []
    for (a, c), nn, lu in ((((px, pg, 140), (15900, 1800, 90)), 15, 620), (((px, pg, 170), (*U.osiowo(2700, 0), 260)), 16, 420), (((2500, -900, 260), (px, pg, 120)), 9, 240), (((18500, 1500, 120), (22000, 1100, 330)), 8, 380), (((5750, 3350, 420), (*U.osiowo(-600, 0), 160)), 9, 380)):
        t = (np.arange(nn) + .5) / nn; a, c = np.array(a, float), np.array(c, float); q = a + (c - a) * t[:, None]; q[:, 2] += 4 * t * (1 - t) * lu; T.append(np.column_stack([q, np.full(nn, math.atan2(c[1] - a[1], c[0] - a[0]))]))
    T = np.concatenate(T); instancje('MR promy', statek('kurier'), T[:, 0], T[:, 1], T[:, 2], T[:, 3], 1.5)
    s = Bryla(); s.rura(np.array([(-46, 0, 0), (-150, 0, 0), (-330, 0, 0)]), [3.2, 2.0, .3], (.55, .75, 1.0, .85), 5); instancje('MR smugi promów', s.wzor('smuga'), T[:, 0], T[:, 1], T[:, 2], T[:, 3])
    instancje('MR jachty w locie', statek('jacht'), [9500, 13300, 16600, 19300, 6400], [4300, 2100, 4700, 700, 1500], [300, 260, 420, 210, 330], [rad(20), rad(-150), rad(65), rad(8), rad(-28)])


# ═══ Zieleń ═══
def palma_drzewo(i):
    """Palma królewska albo daktylowa: 17–22 m, dziewięć–dwanaście pierzastych liści."""
    b = Bryla(); L = _r(61, i); H = (18.0, 22.0, 15.0)[i]; k = (.16, .115, .07, 0.0); S = np.array([(0, 0, 0), (.5 * i, .3, H * .5), (.9 * i, .2, H)]); b.rura(S, [.42, .30, .26], k, 5); w = S[-1]; n = (11, 10, 13)[i]
    for j in range(n):
        f, zw = 2 * PI * j / n + L.uniform(-.2, .2), L.uniform(.35, 1.0); d = np.array([math.cos(f), math.sin(f), 0]); s = np.array([-d[1], d[0], 0]); r = np.linspace(0, 1, 5); q = w + np.outer(r * 6.2, d); q[:, 2] += 2.3 * r - 5.4 * zw * r ** 2; sz = np.array([.35, 1.15, 1.25, .9, .1]); c = (.070 * L.uniform(.8, 1.25), .135, .032, 1.0)
        for z in (-1, 1): e = q + z * s * sz[:, None]; e[:, 2] -= sz * .45; b.pasmo(q, e, c, False)
    return b.wzor(f'palma {i}', P.material_roslin())


def zielen():
    L = _r(51); W = [palma_drzewo(i) for i in range(3)]; Q = []
    def rzuc(x, g, p, od=8.0, do=1e9): d = U.lad(x, g); s = U.piasek(x, g); m = (d > s + od) & (d < do) & (L.random(len(x)) < p) & (U.zapad(x, g) < -20); return np.stack([x[m], g[m]], 1)
    n = 90000; Q.append(rzuc(L.uniform(-880, 24800, n), L.uniform(20, 780, n), .30)); Q.append(rzuc(L.uniform(-880, 2900, 60000), L.uniform(300, 7600, 60000), .55)); u = np.arange(-3150, 1400, 13.0)      # pas przy kanale, aleja pnia, liście, falochron, zapora
    for v in (-34, 34, -150, 150): x, g = U.osiowo(u, v + 0 * u); Q.append(rzuc(x, g, .95, -10))
    for i, s in U.LISCIE: K, r = U.lisc(i, s, 40); x, g, k = _wzdluz(K, 11.0, 60); z = np.where(np.arange(len(x)) % 2, 9.0, -9.0); Q.append(np.stack([x - np.sin(k) * z, g + np.cos(k) * z], 1))
    for a, c in U.FALOCHRON: x, g, k = _wzdluz(U.luk_falochronu(a, c, U.R_FALOCHRONU - 60), 12.0); Q.append(np.stack([x, g], 1))
    f = np.linspace(.03, PI - .03, 1700)
    for q in (1.012, 1.066, 1.074): x, g = U.punkt_zapadu(q, f); Q.append(np.stack([x, g], 1)[g > 30])
    for a, c, _ in U.KIELICHY: r, f = 270 * np.sqrt(L.random(420)), L.uniform(0, 6.28, 420); Q.append(rzuc(a + r * np.cos(f), c + .85 * r * np.sin(f), .8))
    for (a, c), r, gr in U.ATOLE: f, q = L.uniform(0, 6.28, 900), r + L.uniform(-gr * .4, gr * .4, 900); Q.append(rzuc(a + q * np.cos(f), c + q * np.sin(f), .8, -30))
    n = 40000; Q.append(rzuc(L.uniform(17300, 20500, n // 4), L.uniform(2750, 3420, n // 4), .28)); x = L.uniform(-850, 20800, n); g = U.brzeg_gor(x) + L.uniform(30, 520, n); Q.append(rzuc(x, g, .5)); Q = np.concatenate(Q); h = teren.h(Q[:, 0], Q[:, 1]); w = L.integers(0, 3, len(Q))
    for i in range(3): m = w == i; s = L.uniform(.85, 1.5, m.sum()); instancje(f'MR palmy {i}', W[i], Q[m, 0], Q[m, 1], h[m] - .3, L.uniform(0, 6.28, m.sum()), s, np.stack([L.random(m.sum()), .5 + 0 * s, 0 * s], 1))
    # Dżungla na wzgórzach i gaje przy plażach: kępy z zestawu przyrody.
    kx, kg = np.meshgrid(np.arange(-880, 20900, 41.0), np.arange(6900, 11250, 37.0)); kx, kg = kx.ravel() + L.uniform(-18, 18, kx.size), kg.ravel() + L.uniform(-16, 16, kx.size); d = U.lad(kx, kg); ok = (d > 150) & U.obszar(kx, kg); kx, kg = kx[ok], kg[ok]; hh = teren.h(kx, kg); ok = hh > teren.poklad(kx, kg) + 2; kx, kg, hh = kx[ok], kg[ok], hh[ok]
    e = 16.0; ax, ag = (teren.h(kx + e, kg) - teren.h(kx - e, kg)) / (2 * e), (teren.h(kx, kg + e) - teren.h(kx, kg - e)) / (2 * e); nach = np.degrees(np.arctan(np.hypot(ax, ag))); ok = (nach < 50) & (L.random(len(kx)) < np.where(hh < 60, .55, .93)); kx, kg, hh, ax, ag, nach = (q[ok] for q in (kx, kg, hh, ax, ag, nach))
    kl = np.array([0, 13, 25, 36]); sp = kl[np.abs(nach[:, None] - kl[None]).argmin(1)]; kat = np.where(sp == 0, L.uniform(0, 6.28, len(kx)), np.arctan2(-ag, -ax)); v = L.integers(0, 2, len(kx)); sk = np.where(hh > 900, 'mieszany', 'lisciasty')
    for s in ('lisciasty', 'mieszany'):
        for q in kl:
            for j in range(2):
                m = (sk == s) & (sp == q) & (v == j)
                if m.any(): instancje(f'MR las {s} {q}{j}', P.wzor_kepy(s, int(q), j, 27.0, 7.6, 2), kx[m], kg[m], hh[m], kat[m], L.uniform(.85, 1.35, m.sum()), np.stack([L.random(m.sum()), .8 + 0 * kx[m], 0 * kx[m]], 1))
    n = 34000; x, g = L.uniform(-880, 24900, n), L.uniform(60, 7600, n); q = rzuc(x, g, np.where(x < 2900, .62, .14), 26); q = q[(q[:, 0] < 20900) | (q[:, 1] > 3950) | (np.abs(q[:, 1] - 2380) < 80) | (np.abs(q[:, 0] - 23150) < 85)]; q = q[(q[:, 0] < 20900) | (q[:, 1] < 3900)]; instancje('MR gaje', P.wzor_kepy('lisciasty', 0, 0, 14.0, 6.6, 1), q[:, 0], q[:, 1], teren.h(q[:, 0], q[:, 1]), L.uniform(0, 6.28, len(q)), L.uniform(.8, 1.2, len(q)), np.stack([L.random(len(q)), .8 + 0 * q[:, 0], 0 * q[:, 0]], 1))
    print(f'  zieleń: {len(h)} palm, {len(kx)} kęp na wzgórzach, {len(q)} gajów', flush=True)
