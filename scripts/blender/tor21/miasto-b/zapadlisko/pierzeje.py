# ZAPADLISKO · zabudowa półek: kamienice Złotego Sierpa (tarasowe grzbiety z ogrodami), czynszówki Środka, skupiska domów z kontenerów Dołu, ciche salony.
# Modele stoją prosto wzdłuż X (przód −Y, ku przepaści), na końcu wyginają się na łuk swojego rzędu.
import math
import numpy as np
import miejsca as M
from detal import *
from siatka import S, PI, barwa, gladko, jedn, los, mieszaj, obrot, odsun, okrag, owal, prostokat, wygnij


def _r_rzedu(*nazwy): a = np.linspace(.15, PI - .15, 60); return float(np.mean([M.promien_krzywizny(M.q_rzedu(*M.RZEDY[n]), a).mean() for n in nazwy]))
def _ld(q): return dict(n0=np.asarray(q))


def grzbiet(x0, x1, przod, tyl, n, fala=0.0, faza=0.0, rogi=6.0, okres=46.0):
    """Obrys piętra: falujące lico od przepaści, spokojny tył, zaokrąglone końce."""
    t = np.linspace(-1, 1, n); x = (x0 + x1) / 2 + (x1 - x0) / 2 * np.sin(t * PI / 2); k = np.sqrt(np.clip(1 - np.abs(t) ** rogi, 0, 1)); f = fala * (np.sin(x * 2 * PI / okres + faza) + .45 * np.sin(x * 2 * PI / okres * 1.7 + faza * 1.6)) * k; m = min(przod, tyl) * .22
    a = np.stack([x, -(m + (przod - m) * k) - f], 1); b = np.stack([x, m + (tyl - m) * k + f * .35], 1)[::-1]; return np.concatenate([a, b])


def _dach(s, ob, z, ziarno, lod, basen=None, zielen=.6):
    """Taras na dachu: posadzka, trawniki, żywopłoty, basen i altana."""
    s.denko(ob, z, POSADZKA if lod < 2 else (.30, .30, .20, 0.))
    if lod == 2: return []
    sr = ob.mean(0); w = odsun(ob, -5.0) if lod == 0 else sr + (ob - sr) * .84; s.denko(w, z + .5, TRAWA); L = los(ziarno, 3)
    if basen: x, y, sx, sy = basen; o = owal(sx, sy, 20 if lod == 0 else 10, x, y, 2.6); s.denko(odsun(o, 2.6), z + .8, BIEL); s.denko(o, z + 1.1, BASEN)
    if lod: return []
    s.pasmo(np.column_stack([w, np.full(len(w), z)]), np.column_stack([w, np.full(len(w), z + .5)]), KAMIEN); n = len(ob)
    for i in range(3): a = L.uniform(0, 1); zywoplot(s, krawedz(odsun(ob, -3.0), a, a + .16), z + .4, 2.6, 2.4, (KRZEW, KRZEW2)[i % 2], ziarno + i)
    lo, hi = w.min(0), w.max(0); q = np.column_stack([L.uniform(lo[0], hi[0], 60), L.uniform(lo[1], hi[1], 60)]); a, b = w, np.roll(w, -1, 0); d = np.min([(b[j, 0] - a[j, 0]) * (q[:, 1] - a[j, 1]) - (b[j, 1] - a[j, 1]) * (q[:, 0] - a[j, 0]) for j in range(n)], 0) if n < 200 else 0; q = q[(d > 0)]
    if basen: q = q[((q[:, 0] - basen[0]) / (basen[2] / 2 + 5)) ** 2 + ((q[:, 1] - basen[1]) / (basen[3] / 2 + 5)) ** 2 > 1]
    return [np.column_stack([q, np.full(len(q), z + .5)])]


def _swiatlo_sierpa(s, lod):
    def tlo(P, N): b = 1 - np.abs(N[:, 2]); z = P[:, 2]; e = .70 * np.exp(-np.maximum(z, 0) / 11) * b + np.where(N[:, 2] < -.35, .85, 0) + np.where(N[:, 2] > .8, .16, 0) + .05; return e[:, None] * ZLOTY
    if lod == 2: return swiec(s, [], tlo=lambda P, N: np.where((np.abs(N[:, 2]) < .5)[:, None], np.array((.33, .19, .10)) + .35 * np.exp(-P[:, 2:] / 14) * ZLOTY, .15 * ZLOTY))
    return swiec(s, [], tlo=tlo)


L2_SCIANA = (.30, .275, .235, 0.)
def sierp(i, lod=0):
    """Trzy kamienice: 0 „Fala” 128 m, 1 „Dwie Wieże” 178 m, 2 „Brama” 236 m."""
    s = S(lod); D = []; dl = M.DL_SIERP[i]; n = [max(9, round(dl / 9.6)), 7 if i < 2 else 8, 4][lod]; h = 14.0
    def pietra(ob_z, k0, k1, wierzch=True, basen=None, ziarno=0, krok=1):
        """ob_z(k) → obrys piętra k; niższe piętro ma taras tam, gdzie wyższe się cofa."""
        if lod == 2:
            a = ob_z(k0); b = ob_z((k0 + k1) // 2); s.slup(a, k0 * h, k1 * h, L2_SCIANA, (.26, .27, .17, 0.), zwez=.93); return
        for k in range(k0, k1):
            o = ob_z(k); arka = k == 0
            if arka:
                w = odsun(o, -4.5); arkady(s, np.vstack([w, w[:1]]), 0, 10.0, 7.0, 11.0, lod=lod); P = lambda q, t: np.column_stack([q, np.full(len(q), t)])
                if lod == 0: s.pasmo(P(w, 10), P(o, 11.2), SPOD); s.pasmo(P(o, 11.2), P(o, 13.2), BIEL, True, 50); s.pasmo(P(o, 13.2), P(odsun(o, -.9), 14.9), BIEL, True, 50); f = krawedz(w, .02, .48); markizy(s, f, 9.4, 11.0, 5.0, .6, ziarno)
                else: s.pasmo(P(w, 10), P(o, 14.9), BIEL, True, 50)
            else: warstwa(s, o, k * h, h, 4.5, swiatlo=CIEPLA if k % 5 == 0 else CICHA, lod=lod)
            g = ob_z(k + 1) if k + 1 < k1 else None
            if g is None: D.extend(_dach(s, odsun(o, -.6) if lod == 0 else o, k * h + h + .3, ziarno + k, lod, basen))
            else:
                s.denko(odsun(o, -.6) if lod == 0 else o, k * h + h + .2, POSADZKA)
                if lod == 0 and np.abs(g - o).max() > 7 and len(g) == len(o): zywoplot(s, krawedz(odsun(o, -2.0), .03 + .1 * (k % 3), .40 + .05 * (k % 2)), k * h + h + .2, 2.4, 2.0, (KRZEW, KRZEW2)[k % 2], ziarno + k)
    if i == 0:
        pietra(lambda k: grzbiet(-dl / 2 + 5.2 * max(0, k - 1) ** 1.05, dl / 2 - 2.1 * max(0, k - 2) ** 1.2, 36 - 1.9 * k, 34 - 1.2 * k, n, 3.4 if k else 0, k * .75), 0, 9, basen=(18, -3, 26, 13), ziarno=20)
    if i == 1:
        f = lambda k: grzbiet(-dl / 2 + 2.5 * k, dl / 2 - 2.5 * k, 37 - 2.4 * k, 35 - 1.0 * k, n, 2.6 if k else 0, k * .6, okres=58); pietra(f, 0, 4, basen=(6, -6, 34, 14), ziarno=31); m = [16, 8, 5][lod]
        for x, y, a, b, k1, z in ((-52, 4, 46, 40, 11, 1), (50, 2, 40, 36, 8, 2)):
            pietra(lambda k, x=x, y=y, a=a, b=b: owal(a - 1.1 * (k - 4) + 2.2 * math.sin(k * 1.1), b - .8 * (k - 4), m, x + 1.0 * (k - 4) * (1 if x < 0 else -1), y, 2.4, .05 * k), 4, k1, basen=(x + (6 if x < 0 else -4), y, 16, 10), ziarno=35 + z)
    if i == 2:
        f = lambda k: grzbiet(-dl / 2 + 8.0 * max(0, k - 1), dl / 2 - 5.0 * max(0, k - 2), 38 - 2.6 * max(0, k - 1), 35 - 1.4 * k, n, 3.0 if k else 0, k * .7, okres=64)
        if lod == 2: s.slup(grzbiet(-118, -19, 34, 32, n), 0, 28, L2_SCIANA); s.slup(grzbiet(19, 118, 34, 32, n), 0, 28, L2_SCIANA); s.slup(f(3), 28, 98, L2_SCIANA, (.26, .27, .17, 0.), dol=(.45, .30, .15, 0.), zwez=.90)
        else:
            q = [n // 2 + 2, 6][lod]; pietra(lambda k: grzbiet(-118, -19, 37 - k, 34, q, 1.8 * (k > 0), .4 * k, 8), 0, 2, ziarno=41); pietra(lambda k: grzbiet(19, 118, 37 - k, 34, q, 1.8 * (k > 0), 1 + .4 * k, 8), 0, 2, ziarno=43)
            s.denko(f(2), 28.0, SPOD, True); pietra(f, 2, 7, basen=(-22, -4, 40, 15), ziarno=45)
            for z in (-1, 1): s.cz([[(z * 19.4, -25, 0), (z * 19.4, 25, 0), (z * 19.4, 25, 27), (z * 19.4, -25, 27)][::-z]], SALA)      # oświetlone ściany przejazdu
            if lod == 0:
                x = np.linspace(-17, 17, 9); S_ = np.column_stack([x, np.full(9, -33.0), 27.4 - 7.0 * (np.abs(x) / 17) ** 2.4]); s.rura(S_, .8, CIEPLA, 5); s.rura(S_ + (0, 66, 0), .8, CIEPLA, 5); s.pudla([(x, y, 26.2) for x in (-9, 0, 9) for y in (-18, 0, 18)], [(5, 5, 1.0)], LAMPA, dol=LAMPA)
        z = 98.3 if lod < 2 else 98; s.toczona([(13, z, OKNA), (13, z + 9, BIEL), (16, z + 10.5, BIEL), (15.4, z + 12, MUSZLA), (11, z + 17.5, MUSZLA), (4, z + 20.6, ZLOTO), (.4, z + 24, None)], (44, 2, 0), [22, 10, 5][lod])
    _swiatlo_sierpa(s, lod); s.odksztalc(wygnij(_r_rzedu('sierp_a', 'sierp_b'))); d = np.concatenate(D) if D else np.zeros((0, 3)); return s, (drzewa_na(wygnij(_r_rzedu('sierp_a', 'sierp_b'))(d)[::2], d[::2, 2], 50 + i, (6, 10)) if len(d) else d)


# ── Środek: czynszówki załogi ──
def _fasada(s, x0, x1, y, z0, z1, strona, sciana, ziarno, lod, przesla=9.0, kody=OKNA, szew=14.0):
    """Lico w płaszczyźnie y: okna między filarami, co cztery piętra płyta. `strona` −1 — lico w −Y."""
    q = lambda xa, xb, ya, za, zb: [(xa, ya, za), (xb, ya, za), (xb, ya, zb), (xa, ya, zb)][::1 if strona < 0 else -1]
    if lod == 2: s.cz([q(x0, x1, y, z0, z1)], sciana); return
    s.cz([q(x0, x1, y, z0, z1)], kody)
    if lod == 1:
        for k in np.arange(z0 + szew, z1 + 1, szew): s.cz([q(x0, x1, y + strona * .8, k - 4.2, k)], sciana)
        n = max(1, round((x1 - x0) / (przesla * 2))); x = np.linspace(x0 + 1.6, x1 - 1.6, n + 1); s.cz([q(e - 1.6, e + 1.6, y + strona * .9, z0, z1) for e in x], sciana)
        return
    n = max(1, round((x1 - x0) / przesla)); L = los(ziarno, 31); x = np.linspace(x0, x1, n + 1); w = np.where(L.random(n + 1) < .22, 3.2, 1.7); w[[0, -1]] = 2.6; xc = np.clip(x, x0 + w / 2, x1 - w / 2); s.pudla(np.column_stack([xc, np.full(n + 1, y + strona * .4), np.full(n + 1, z0)]), np.column_stack([w, np.full(n + 1, 1.0), np.full(n + 1, z1 - z0)]), sciana, False, bez_boku=(2 if strona < 0 else 0,))
    for k in np.arange(z0 + szew, z1 - 2, szew): s.pudlo((x0 + x1) / 2, y + strona * .8, k - 1.3, x1 - x0, 1.8, 1.3, barwa(sciana, .72), barwa(sciana, .9), barwa(sciana, .5))


def _blok(s, x0, x1, y0, y1, z0, z1, sciana, ziarno, lod, dach=SMOLA):
    _fasada(s, x0, x1, y0, z0, z1, -1, sciana, ziarno, lod); _fasada(s, x0, x1, y1, z0, z1, 1, sciana, ziarno + 1, lod)
    for x, z in ((x0, -1), (x1, 1)): s.cz([[(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)][::z]], barwa(sciana, .82))
    if lod == 0:
        P = lambda o, t: np.column_stack([o, np.full(len(o), t)]); o = prostokat(x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2); a = odsun(o, .9); b = odsun(o, -.9); s.pasmo(P(o, z1 - 1.6), P(a, z1 - .4), barwa(sciana, .6)); s.pasmo(P(a, z1 - .4), P(a, z1 + 1.6), sciana); s.pasmo(P(a, z1 + 1.6), P(b, z1 + 1.6), sciana); s.pasmo(P(b, z1 + 1.6), P(b, z1), barwa(sciana, .6)); s.denko(b, z1, dach)
    else: s.cz([[(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]], dach)


def srodek(i, lod=0):
    """Trzy kwartały: 0 „Galeriowiec”, 1 „Studnia” z podwórzem, 2 „Schodki” z targiem na dachu."""
    s = S(lod); dl = M.DL_SRODEK[i]; L = los(61, i); kol = ((OCHRA, MORSKI, PIASKI), (CEGLA, SZARY, OCHRA), (MORSKI, OCHRA, SZARY))[i]; kol = [mieszaj(k, (.24, .21, .17, 0), .25) for k in kol]; z0 = 9.0
    if i == 0: B = [(-59, -16, -34, 30, 100), (-16, 23, -37, 34, 128), (23, 59, -31, 31, 86)]
    elif i == 1: B = [(-83, -30, -37, 34, 112), (-30, 30, 12, 36, 98), (-30, 30, -37, -16, 58), (30, 83, -35, 35, 142)]
    else: B = [(-110, -62, -36, 34, 70), (-62, -8, -38, 35, 98), (-8, 52, -36, 33, 126), (52, 110, -38, 34, 84)]
    for j, (x0, x1, y0, y1, z1) in enumerate(B): _blok(s, x0, x1, y0, y1, z0 if lod < 2 else 0, z1, kol[j % 3] if lod < 2 else mieszaj(barwa(kol[j % 3], .55), (.10, .075, .05, 0), .4), 70 + i * 10 + j, lod, (SMOLA, RDZA2, BLACHA)[j % 3])
    if lod == 2: return _swiatlo_srodka(s, i, lod)
    xa, xb = -dl / 2, dl / 2; P = np.array([(x, -38.5) for x in np.linspace(xa, xb, 2 if lod else int(dl / 11))]); T = np.array([(x, 36.5) for x in np.linspace(xb, xa, 2 if lod else int(dl / 11))])
    for q in (P, T): arkady(s, q, 0, 7.6, 6.0, 9.0, barwa(kol[0], .7), barwa(ZAPLECZE, .0) if False else (.70, .36, .11, .61), 80 + i, lod)
    s.pudlo(0, -1, 7.6, dl, 77.5, 1.8, barwa(kol[1], .6), barwa(kol[1], .8), SPOD)
    for z in (-1, 1): s.cz([[(z * dl / 2, -32, 0), (z * dl / 2, 30, 0), (z * dl / 2, 30, 7.6), (z * dl / 2, -32, 7.6)][::z]], barwa(kol[0], .6))
    if lod:
        for j, (x0, x1, y0, y1, z1) in enumerate(B): [s.pudlo(x0 + (x1 - x0) * u, (y0 + y1) / 2 + v, z1, 13, 10, 6, KONTENERY[(j + e) % 6], SMOLA) for e, (u, v) in enumerate(((.3, 9), (.68, -8)))]
        return _swiatlo_srodka(s, i, lod)
    markizy(s, P, 7.4, 9.0, 5.5, .72, 90 + i); markizy(s, T, 7.4, 9.0, 4.5, .4, 95 + i)
    for j, (x0, x1, y0, y1, z1) in enumerate(B):
        c = (x0 + x1) / 2; w = x1 - x0
        for k in range(int(L.integers(2, 5))):                                                 # nadbudówki na dachach
            a = L.uniform(9, 17); kontener(s, L.uniform(x0 + 10, x1 - 10), L.uniform(y0 + 8, y1 - 8), z1, a, L.uniform(7, 12), L.uniform(4, 8), KONTENERY[int(L.integers(0, 6))], L.uniform(-.1, .1), int(L.integers(0, 999)), .7)
        s.toczona([(4.2, z1, BLACHA), (4.2, z1 + 1, RDZA), (4.5, z1 + 8.5, RDZA), (2.6, z1 + 10.6, RDZA2), (.3, z1 + 11, None)], (x0 + 7, y1 - 8, 0), 10)
        pasek(s, [(x0 + 3, y0 + 4, z1), (x0 + 3, y0 + 4, z1 + 9)], [(x0 + 3, y0 + 4, z1 + 9), (x1 - 3, y0 + 4, z1 + 9)], .5, RDZA2)
        g = np.arange(z0 + 14, z1 - 6, 14.0); str_ = L.choice((-1, 1), len(g))
        for h in g:                                                                             # galerie z praniem: co druga warstwa, połowa szerokości
            if L.random() < .30: continue
            a, b = sorted(L.uniform(x0 + 2, x1 - 2, 2)); b = max(b, a + 14); b = min(b, x1 - 1); y = y0 - 2.6; s.pudlo((a + b) / 2, y, h, b - a, 3.6, .7, barwa(kol[j % 3], .55), BLACHA, CICHA if L.random() < .4 else SPOD); s.cz([[(a, y - 1.8, h + .7), (b, y - 1.8, h + .7), (b, y - 1.8, h + 1.9), (a, y - 1.8, h + 1.9)]], barwa(kol[(j + 1) % 3], .8))
            for q in np.arange(a + 1.5, b - 2, 3.1):
                if L.random() < .5: k = barwa(TKANINY[int(L.integers(0, 5))], .8); s.cz([[(q, y - 2.2, h + 1.5), (q + 2.1, y - 2.2, h + 1.5), (q + 2.1, y - 2.2, h + 4.3), (q, y - 2.2, h + 4.3)]], k)
    k = B[-1]; schody_boczne(s, k[1] + .3, -4, z0, k[4] - 4, 26, 2.6, -PI / 2, RDZA, swiatlo=LAMPA)
    k = B[0]; schody_boczne(s, k[0] - .3, 0, z0, k[4] - 4, 26, 2.6, PI / 2, RDZA, swiatlo=LAMPA)
    if i == 1:
        for h in (40, 66, 86): s.pudlo(0, -2, h, 62, 3.4, .8, BLACHA, BLACHA, CICHA); kabel(s, (-30, -10, h + 12), (30, 6, h + 10), .08, .25, CIEMNE, 8, LAMPA, 6)
    for q in range(5): a, b = L.uniform(xa + 10, xb - 70), 0; kabel(s, (a, -39, 24 + 7 * q), (a + L.uniform(30, 60), -40, 26 + 6 * q), .05, .22, CIEMNE, 6, barwa(LAMPA, .9) if q % 2 else None, 6)
    if i == 2: s.pudla([(x, y, 98 + .2) for x in np.arange(-54, -14, 9) for y in (-24, -8, 10)], [(5.5, 5.5, 3.4)], (.62, .33, .125, .61), [TKANINY[int(q)] for q in L.integers(0, 5, 15)])
    s.pudlo(xa + 34, -39.6, 13, 2.2, .7, 26, barwa(POMARANCZ, .9), dol=POMARANCZ); s.pudlo(xb - 26, 37.6, 12, 14, .7, 5, barwa(ZAPLECZE, .8), dol=CICHA)
    return _swiatlo_srodka(s, i, lod)


def _swiatlo_srodka(s, i, lod):
    if lod == 2: tlo = lambda P, N: np.where((np.abs(N[:, 2]) < .5)[:, None], np.array((.75, .36, .15)) + .9 * np.exp(-P[:, 2:] / 13) * AMBER, .15 * AMBER)
    else: tlo = lambda P, N: ((1.0 * np.exp(-np.maximum(P[:, 2] - 2, 0) / 9) * (1 - np.abs(N[:, 2])) + np.where(N[:, 2] < -.6, .6, 0) + np.where(N[:, 2] > .8, .22, 0) + .10)[:, None] * AMBER)
    swiec(s, [], tlo=tlo); s.odksztalc(wygnij(_r_rzedu('srodek_a', 'srodek_b'))); return s, np.zeros((0, 10))


# ── Dół: skupiska domów z kontenerów ──
NEON_SKUPISKA = (MAGENTA, POMARANCZ, (.10, .62, .95, .85), FIOLET)
def skupisko(i, lod=0):
    """Kępa domów z kontenerów wspartych jeden na drugim: kładki, rury, jeden kolor szyldów na kępę."""
    s = S(lod); L = los(9, i); dl = M.DL_SKUPISK[i]; ne = NEON_SKUPISKA[i]; nx, ny = max(5, round(dl / 19)), 3; W = []
    for a in range(nx):
        for b in range(ny):
            x = -dl / 2 + (a + .5) * dl / nx + L.uniform(-3, 3); y = (b - 1) * 20 + L.uniform(-3, 3); z = L.uniform(.45, 1.0) * 88 * (1 - (abs(x) / (dl * .62)) ** 2 * .55) * (1.0 if b == 1 else .74); k = 0.0; pal = KONTENERY[int(L.integers(0, 7))]; W.append((x, y, z)); q = 0
            if lod == 2: continue
            while k < z:
                h = L.uniform(7, 13) if lod == 0 else L.uniform(16, 30); h = min(h, z - k + 6); w, g = L.uniform(13, 23), L.uniform(12, 18); kontener(s, x + L.uniform(-3.4, 3.4), y + L.uniform(-2.6, 2.6), k, w, g, h, KONTENERY[int(L.integers(0, 7))] if q % 3 else pal, L.choice((0, 0, .07, -.09, .14)), int(L.integers(0, 9999)), .46, (CICHA, SALA, SALA, barwa(ne, .5)), lod); k += h; q += 1
    if lod == 2:
        for k in range(4): x = (k - 1.5) * dl / 4; z = np.mean([w[2] for w in W if abs(w[0] - x) < dl / 7] or [50]); s.pudlo(x, L.uniform(-6, 6), 0, dl / 4.4, 48, z, barwa(KONTENERY[(k * 2 + i) % 7], .8)[:3] + (0.,), SMOLA)
        return swiec(s, [], tlo=lambda P, N: np.where((np.abs(N[:, 2]) < .5)[:, None], np.array((.55, .30, .14)) + np.array(ne[:3]) * .35 * np.exp(-P[:, 2:] / 40), .10 * np.array(ne[:3]))), np.zeros((0, 10))
    W = np.array(W); n = [9, 3][lod]
    for j in range(n):                                                                          # szyldy: pionowe i poziome, z ramą
        x, y, z = W[int(L.integers(0, len(W)))]; str_ = -1 if L.random() < .6 else 1; pion = j % 2; a, h = (L.uniform(3.4, 6), L.uniform(16, 34)) if pion else (L.uniform(13, 22), L.uniform(4, 7)); c = ne if j % 3 else ZAPLECZE; zz = L.uniform(9, max(12, z - h)); yy = str_ * L.uniform(31, 34); s.pudlo(x, yy, zz, a, 1.2, h, SMOLA, SMOLA, SMOLA); q = yy + str_ * .75; s.cz([[(x - a / 2 + .5, q, zz + .5), (x + a / 2 - .5, q, zz + .5), (x + a / 2 - .5, q, zz + h - .5), (x - a / 2 + .5, q, zz + h - .5)][::1 if str_ < 0 else -1]], barwa(c, L.uniform(.7, 1.0)))
        if lod == 0 and pion: s.pudla([(x, q + str_ * .1, zz + 1.6 + e * 3.4) for e in range(int((h - 2) / 3.4))], [(a - 1.8, .5, 1.4)], barwa((1.0, .9, .8, .81), .8))
    if lod == 0:
        for j in range(10): a, b = W[L.integers(0, len(W), 2)]; h = min(a[2], b[2]) * L.uniform(.35, .9); d = np.linalg.norm(a[:2] - b[:2]); (kabel(s, (*a[:2], a[2]), (*b[:2], b[2]), .10, .3, CIEMNE, 7, LAMPA if j % 2 else barwa(ne, .8), 6) if d > 12 else None)
        for j in range(5):
            a = W[int(L.integers(0, len(W)))]; h = L.uniform(14, 46); b = L.uniform(-1, 1); pasek(s, [(a[0] - 12, -31.5, h)], [(a[0] + 16, -31.5, h)], 2.6, BLACHA); s.cz([[(a[0] - 12, -33, h + 1.3), (a[0] + 16, -33, h + 1.3), (a[0] + 16, -33, h + 2.6), (a[0] - 12, -33, h + 2.6)]], RDZA)
        for j in range(4): x = L.uniform(-dl / 2, dl / 2); y = 31 * (1 if j % 2 else -1); s.rura([(x, y, 0), (x, y, L.uniform(30, 60)), (x + 6, y * .8, 66), (x + 6, y * .3, 70)], 1.3, RDZA if j % 2 else SMOLA, 6)
        for j in range(3): schody_boczne(s, W[j * 3][0], -32, 0, W[j * 3][2] * .8, 14, 2.2, PI, RDZA, swiatlo=barwa(ne, .9))
        for j, (x, y, z) in enumerate(W[::4]): s.toczona([(2.6, z + 4, RDZA), (2.8, z + 10, RDZA2), (.2, z + 11.5, None)], (x, y, 0), 8)
        s.pudla([(x, -34.5, 0) for x in np.arange(-dl / 2 + 8, dl / 2 - 6, 13)], [(8, 4.5, 3.6)], (.62, .30, .11, .61), [barwa(TKANINY[int(q)], .8) for q in L.integers(0, 5, len(np.arange(-dl / 2 + 8, dl / 2 - 6, 13)))])      # stragany u stóp
    cn = np.array(ne[:3]); swiec(s, [], tlo=lambda P, N: (np.exp(-np.maximum(P[:, 2] - 1, 0) / 16) * .85 * (1 - np.abs(N[:, 2])) + np.where(N[:, 2] > .7, .12, .05))[:, None] * (cn * .55 + np.array((1.0, .45, .15)) * .45) + (.16 * np.exp(-((P[:, 2] % 26) / 7) ** 2) * (1 - np.abs(N[:, 2])))[:, None] * np.array((1.0, .55, .25)))
    return s, np.zeros((0, 10))


def salon(i, lod=0):
    """Ciche salony w ogrodach Sierpa: 0 — rotunda z kolumnadą w tafli wody, 1 — trzy muszle nad salą."""
    s = S(lod); n = [32, 10, 5][lod]
    if i == 0:
        s.toczona([(40, 0, KAMIEN), (40, 1.4, BIEL), (38.6, 1.6, None)], n=n); s.toczona([(38.6, 1.2, BASEN), (26, 1.2, None)], n=n); s.toczona([(26, 0, BIEL), (26, 2.2, POSADZKA), (18, 2.2, SALA), (18, 12, SPOD), (25, 13, BIEL), (26, 14.6, BIEL), (25, 15.6, MUSZLA), (19, 17, OKNA), (19, 21, BIEL), (20, 22, MUSZLA), (16, 27.5, MUSZLA), (9, 31.6, MUSZLA), (3, 33.4, ZLOTO), (.3, 38, None)], n=n)
        if lod < 2: f = np.arange(16 if lod == 0 else 8) * 2 * PI / (16 if lod == 0 else 8); s.pudla(np.column_stack([23.6 * np.cos(f), 23.6 * np.sin(f), 0 * f + 2.2]), [(1.8, 1.8, 11)], BIEL, False, f)
        for q in range(4 if lod == 0 else 0): f = q * PI / 2 + PI / 4; s.pudlo(32 * math.cos(f), 32 * math.sin(f), .6, 14, 5, 1.2, BIEL, POSADZKA, kat=f)
    else:
        s.slup(owal(84, 44, n), 0, 2, KAMIEN, POSADZKA)
        for x, r, h in ((-24, 17, 17), (2, 22, 25), (28, 15, 14)):
            t = np.linspace(0, PI, [13, 7, 4][lod]); u = np.linspace(-1, 1, [7, 4, 2][lod]); T, V = np.meshgrid(t, u, indexing='ij'); k = 1 - .30 * V ** 2; Q = np.stack([x + r * np.cos(T) * k, V * 19 + 3 * np.sin(T), 2 + h * np.sin(T) ** .8 * (1 - .22 * (V + 1) / 2)], -1); s.plat(Q, MUSZLA, odwroc=False); s.plat(Q - (0, 0, .9), (.62, .46, .24, 0.), odwroc=True); s.plat(np.stack([Q[:, 0], Q[:, 0] - (0, 0, .9)], 1), CIEPLA, False, odwroc=True)
            a = Q[:, len(u) // 2] * (1, 0, 1); s.tr([[(x, a[j, 1], 2), a[j + 1], a[j]] for j in range(len(a) - 1)], SALA); s.tr([[(x, a[j, 1], 2), a[j], a[j + 1]] for j in range(len(a) - 1)], SALA)
        s.denko(owal(60, 9, n, 0, -26, 2.6), 1.0, BASEN); s.slup(owal(64, 13, n, 0, -26, 2.6), 0, .8, BIEL, BIEL)
    tl = lambda P, N: ((.55 * np.exp(-np.maximum(P[:, 2] - 1, 0) / 10) + np.where(N[:, 2] < -.4, .7, 0) + .10)[:, None] * ZLOTY)
    return swiec(s, [], tlo=tl), np.zeros((0, 10))
