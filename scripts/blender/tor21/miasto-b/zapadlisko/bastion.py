# ZAPADLISKO · bastiony ujścia: przęsła 1007 i 1011. Ściana kanału przechodzi w miasto: filar styku domyka przekrój sąsiedniego przęsła, za nim tarasy
# między przyporami jak żebra kanału, głowica z pięter tej samej wysokości co mury półek (linie gzymsów biegną po niej dalej) i schodkowy przekrój
# półek od strony kanału. Na zachodzie chłodna Wieża Celna, na wschodzie skręcona Latarnia. Układ planu; wschodni bastion to odbicie zachodniego.
import math
import numpy as np
import miejsca as M
from detal import *
from port import napis
from siatka import S, PI, barwa, gladko, jedn, los, mieszaj, obrot, odsun, okrag, owal, prostokat

U = M.U
KROK = 1891.958
X_SR = U.ZAPAD['x']; X_STYK, X_GLOWY, X_UJSCIA = X_SR - 2.5 * KROK, 6175.0, X_SR - U.ZAPAD['a'] + 14      # granica przęsła 1006 / 1007, początek głowicy, krawędź przepaści
G0, G_TARAS, G_TYL = M.G_CIECIA, -650.0, 45.0                              # lico przy kanale, lico górnej części, tył głowicy
H_KANALU, H_POMOST, H_PASAZ = -2194.0, -206.0, 9.0                         # dno kanału, pomost nabrzeża i strop pasażu sąsiednich przęseł
# Poziomy jak półki: (dół, góra, ściana, okap, linia u góry, udział okien, dobudówki)
PASY = [(-560., M.GORA, (.60, .55, .455, 0.), BIEL, CIEPLA, .92, 0.), (-1100., -560., (.42, .335, .235, 0.), (.50, .42, .31, 0.), (1.0, .50, .16, .81), .80, .10), (-1640., -1100., (.205, .115, .070, 0.), RDZA, POMARANCZ, .62, .12), (H_KANALU, -1640., (.085, .076, .072, 0.), BETON_J, MAGENTA, .50, .33)]


def _q(x0, x1, g, h0, h1, z=1): return [(x0, g, h0), (x1, g, h0), (x1, g, h1), (x0, g, h1)][::z]      # lico ku kanałowi dla z = 1
def lico(s, x0, x1, g, h0, h1, nr, lod, L, pietro=45.0, przeslo=26.0, gleb=9.0):
    """Fasada w płaszczyźnie g zwrócona ku kanałowi, od h0 do h1, w stylu poziomu nr. Filary co przęsło, płyty co piętro, arkady, loggie, dobudówki."""
    _, _, sc, ok, li, okna, dob = PASY[nr]; w = x1 - x0
    if w < 4 or h1 - h0 < 4: return
    if lod == 2: s.cz([_q(x0, x1, g, h0, h1)], mieszaj(barwa(sc, .62), (.13, .085, .045, 0), .45)); return
    m = max(1, round((h1 - h0) / pietro)); z = np.linspace(h0, h1, m + 1); n = max(1, round(w / przeslo)); x = np.linspace(x0, x1, n + 1)
    if lod == 1:
        s.cz([_q(x0, x1, g + 4, h0, h1)], OKNA)
        for a, b in zip(z, z[1:]): s.cz([_q(x0, x1, g, b - pietro * .32, b)], sc); s.cz([[(x0, g, b - pietro * .32), (x0, g + 4, b - pietro * .32), (x1, g + 4, b - pietro * .32), (x1, g, b - pietro * .32)]], barwa(li, .35))
        return
    for i, (a, b) in enumerate(zip(z, z[1:])):
        lk = i % 3 == 1; gg = g + (gleb if lk else 2.5); los_ = L.random(n) < okna; c = np.where(los_[:, None], np.array(OKNA), np.array(barwa(sc, .55))); u = np.nonzero(np.diff(np.concatenate([[-1], los_.astype(int), [-1]])))[0]      # sąsiednie pola z tym samym wypełnieniem jako jedna ściana
        for p, q in zip(u, u[1:]): s.cz([_q(x[p], x[q], gg, a, b - 3)], c[p])
        s.pudla(np.column_stack([x, np.full(n + 1, g + 1.2), np.full(n + 1, a)]), np.column_stack([np.where(np.arange(n + 1) % 4 == 0, 4.6, 2.4), np.full(n + 1, 5.0), np.full(n + 1, b - a - 2)]), sc, False, bez_boku=(2,))
        s.pudlo((x0 + x1) / 2, g + 2.6, b - 3.2, w, 13.4, 3.2, ok, barwa(ok, .8), barwa(li, .30) if lk else SPOD)
        if lk:                                                                                  # loggia: łuki, świecące zaplecze, balustrada
            f = np.linspace(0, PI, 7); xs = (x[:-1] + x[1:]) / 2; r = (x[1] - x[0]) / 2 - 1.6; top = b - 3
            for k in range(6): A, B = r * math.cos(f[k]), r * math.cos(f[k + 1]); ha, hb = top - 13 + 12 * math.sin(f[k]), top - 13 + 12 * math.sin(f[k + 1]); s.cz(np.stack([np.column_stack([xs + B, 0 * xs + g - 1.4, 0 * xs + hb]), np.column_stack([xs + A, 0 * xs + g - 1.4, 0 * xs + ha]), np.column_stack([xs + A, 0 * xs + g - 1.4, 0 * xs + top]), np.column_stack([xs + B, 0 * xs + g - 1.4, 0 * xs + top])], 1), sc)
            p = L.random(n) < .42; k = [barwa((SALA, CICHA, li)[int(q)], L.uniform(.5, 1.0)) for q in L.integers(0, 3, n)]; s.cz(np.stack([np.column_stack([xs - r + 2, 0 * xs + gg - .3, 0 * xs + a + 1]), np.column_stack([xs + r - 2, 0 * xs + gg - .3, 0 * xs + a + 1]), np.column_stack([xs + r - 2, 0 * xs + gg - .3, 0 * xs + a + 15]), np.column_stack([xs - r + 2, 0 * xs + gg - .3, 0 * xs + a + 15])], 1)[p], np.array(k)[p]) if p.any() else None
        if dob:
            for q in range(int(L.poisson(dob * n * .34))): dx = L.uniform(9, 22); kontener(s, L.uniform(x0 + dx, max(x0 + dx + 1, x1 - dx)), g - 4.5, a + L.uniform(0, b - a - 14), dx, L.uniform(8, 13), L.uniform(6, 12), KONTENERY[int(L.integers(0, 7))], 0, int(L.integers(0, 9999)), .5, (CICHA, SALA, barwa(li, .6)), 0)
    if nr >= 2:                                                                                 # pionowe neony i rury dołu
        for q in range(max(1, int(w / 170))): xx = L.uniform(x0 + 8, x1 - 8); hh = L.uniform(24, 70); zz = L.uniform(h0 + 10, max(h0 + 11, h1 - hh - 10)); s.pudlo(xx, g - 3, zz, 6, 2, hh, barwa((MAGENTA, POMARANCZ, (.10, .62, .95, .85))[int(L.integers(0, 3))], .9)); s.rura([(xx + 14, g - 2.5, h0), (xx + 14, g - 2.5, h1 - 4)], 1.6, RDZA, 5)


def bok(s, g0, g1, x, h0, h1, nr, lod, L, z=-1):
    """Ta sama fasada na ścianie bocznej (z = −1 patrzy w −x)."""
    T = S(lod); lico(T, g0, g1, 0, h0, h1, nr, lod, L); R = np.array([[0, 1, 0], [1, 0, 0], [0, 0, 1.]]) if z < 0 else np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1.]])
    if not T.ile: return
    if z < 0: T2 = S(lod); T2.dodaj(T, lustro=True); T = T2; R = np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1.]])
    s.dodaj(T, (x, 0, 0), M=R)


def gzyms(s, x0, x1, g, h, nr, lod, wys=1.0):
    """Linia gzymsu na wysokości półki: okap, świecący pas, balustrada; biegnie po licu bastionu dalej niż na łuku."""
    li, ok = PASY[nr][4], PASY[nr][3]; m = (x0 + x1) / 2; w = x1 - x0; s.pudlo(m, g - 4, h - 15, w, 26, 16, ok, barwa(ok, .75), SPOD); s.pudlo(m, g - 4, h - 21, w, 23, 6, li, dol=barwa(li, .5)); s.pudlo(m, g - 16.4, h + 1, w, 1.2, 2.4, ok) if lod == 0 else None


def wielki_luk(s, x, g, h, nr, lod, L, szer=108.0, wys=140.0):
    """Hala na trzy–cztery piętra otwarta na kanał: gruby łuk przed licem, w środku jasne galerie; u góry wiszące ogrody, u dołu neonowy targ."""
    _, _, sc, ok, li, _, _ = PASY[nr]; n = (15, 8, 5)[lod]; f = np.linspace(0, PI, n); r = szer / 2; pr = h + wys - r; K = lambda R, y: np.vstack([[(x + R, y, h)], np.column_stack([x + R * np.cos(f), np.full(n, y), pr + R * np.sin(f)]), [(x - R, y, h)]]); wn, ze, p = K(r, g - 15), K(r + 11, g - 15), K(r + 11, g + 1)
    s.plat(np.stack([wn, ze]), ok, False, odwroc=True); s.plat(np.stack([ze, p]), barwa(ok, .85), False, odwroc=True); s.plat(np.stack([wn, K(r, g - 3.4)]), barwa(ok, .5), False); s.rura(K(r + 1.5, g - 16), 1.8, li, (5, 3, 3)[lod])
    T = K(r, g - 3.4); s.tr([(T[0], T[i], T[i + 1]) for i in range(1, len(T) - 1)], barwa(((1.0, .60, .27, .61), (1.0, .50, .18, .61), (1.0, .34, .12, .61), (.85, .12, .30, .61))[nr], .55))
    if lod: return
    for j, z in enumerate(np.arange(h + 32, h + wys - 24, 34.0)):
        c = r if z < pr else math.sqrt(max(r * r - (z - pr) ** 2, 0)); s.pudlo(x, g - 7, z, 2 * c, 7.4, 2.6, ok, KRZEW if nr < 2 else barwa(ok, .8), li); s.pudlo(x, g - 10.8, z + 2.6, 2 * c, .5, 2.2, ZLOTO if nr < 2 else RDZA)
        if nr < 2: P = np.column_stack([np.linspace(x - c, x + c, 12), np.full(12, g - 11.4)]); zywoplot(s, P, z - 4.5, 2.0, 6.5, KRZEW2 if j % 2 else KRZEW, j)
        else: [s.pudlo(x + u, g - 9, z + 3, 9, 1.4, 13, barwa((MAGENTA, POMARANCZ, (.10, .62, .95, .85))[(j + k) % 3], .9), dol=li) for k, u in enumerate((-c * .55, c * .1, c * .6))]
    s.pudla([(x + u, g - 6.4, h) for u in np.linspace(-r + 9, r - 9, 6)], [(3.0, 3.0, wys * .56)], ok, False); s.pudlo(x, g - 8, h, 2 * r, 15, 3, ok, POSADZKA, li)
    for u in np.linspace(-r + 14, r - 14, 7): k = TKANINY[int(L.integers(0, 5))]; s.pudlo(x + u, g - 11, h + 3, 9, 6, 5, (.85, .48, .20, .61), k)


def _taras_na_dachu(s, x0, x1, g0, g1, h, lod, L, i, l, D):
    """Dach albo półka z ogrodem: posadzka w polach, trawniki, basen, lądowisko, żywopłoty, lampy."""
    nx, ng = max(2, round((x1 - x0) / (18 if lod == 0 else 90)) + 1), max(2, round((g1 - g0) / (18 if lod == 0 else 90)) + 1); X, G = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(g0, g1, ng)); P = np.stack([X, G, np.full(X.shape, h)], -1); c = (P[:-1, :-1] + P[1:, 1:]) / 2; k = np.tile(np.array((.42, .385, .32, .06)), (*c.shape[:2], 1)); k[..., :3] *= L.uniform(.88, 1.1, (*c.shape[:2], 1)); d = np.minimum(np.minimum(c[..., 0] - x0, x1 - c[..., 0]), np.minimum(c[..., 1] - g0, g1 - c[..., 1])); pas = (np.floor(c[..., 1] / 72) % 2 == 0) & (d > 16); k[pas] = (.060, .125, .030, 0.); s.plat(P, k, False)
    if lod: return
    for g in np.arange(g0 + 30, g1 - 20, 48.0):
        for x in np.arange(x0 + 26, x1 - 16, 52.0): l.append((x, g, h + 13, .85, .55, .25, 17)); s.pudlo(x, g, h, .7, .7, 12, BIEL, False); s.pudlo(x, g, h + 12, 2.2, 2.2, 1.6, LAMPA, BIEL, LAMPA)
    n = 46; q = np.column_stack([L.uniform(x0 + 14, x1 - 14, n), L.uniform(g0 + 14, g1 - 14, n)]); q = q[np.floor(q[:, 1] / 72) % 2 == 0]; D.append(np.column_stack([q, np.full(len(q), h)]))


def _taras_waski(s, x0, x1, g0, g1, h, lod, L, l, D, ku=-1):
    """Taras hotelowy nad miastem: basen, trawnik z palmami, parasole na drewnie i żywopłot, na zmianę co ok. 44 m; od krawędzi balustrada i donice."""
    n = max(1, round((x1 - x0) / 44)); d = (x1 - x0) / n; gs, sz = (g0 + g1) / 2, (g1 - g0) / 2 - 5
    if lod == 2: s.cz([[(x0, g0, h), (x1, g0, h), (x1, g1, h), (x0, g1, h)]], (.235, .265, .175, .06)); return
    s.cz([[(x0, g0, h), (x1, g0, h), (x1, g1, h), (x0, g1, h)]], (.42, .385, .32, .06))
    for k in range(n):
        x, r = x0 + (k + .5) * d, int(L.integers(0, 4)) if k % 5 == 4 else (0, 1, 2, 3)[k % 4]
        if r == 0: o = owal(d * .74, sz * 1.45, 18 if lod == 0 else 8, x, gs, 2.6); s.slup(odsun(o, 2.2), h, h + .8, BIEL, BIEL) if lod == 0 else None; s.denko(o, h + .95, (.045, .52, .58, .52))
        elif r in (1, 3):
            o = prostokat(d * .82, sz * 1.7, x, gs, faza=5 if lod == 0 else 0); s.slup(odsun(o, .8), h, h + .7, KAMIEN, KAMIEN) if lod == 0 else None; s.denko(o, h + .8, barwa(TRAWA, L.uniform(.85, 1.2)))
            if lod == 0: q = np.column_stack([L.uniform(x - d * .36, x + d * .36, 5 if r == 1 else 3), L.uniform(gs - sz * .7, gs + sz * .7, 5 if r == 1 else 3)]); D.append(np.column_stack([q, np.full(len(q), h + .6)]))
            if lod == 0 and r == 3: zywoplot(s, np.column_stack([np.linspace(x - d * .38, x + d * .38, 7), np.full(7, gs + ku * sz * .72)]), h + .8, 2.6, 2.4, KRZEW, k)
        else:
            s.pudlo(x, gs, h, d * .86, sz * 1.7, .5, DREWNO, DREWNO) if lod == 0 else s.cz([[(x - d * .43, gs - sz * .85, h + .4), (x + d * .43, gs - sz * .85, h + .4), (x + d * .43, gs + sz * .85, h + .4), (x - d * .43, gs + sz * .85, h + .4)]], DREWNO)
            if lod == 0:
                for u in np.arange(-d * .32, d * .33, 8.4):
                    for v in np.arange(-sz * .55, sz * .56, 9.0): c = TKANINY[int(L.integers(0, 4))]; s.toczona([(3.1, h + 2.9, c), (.1, h + 4.0, None)], (x + u, gs + v, 0), 7)
        if lod == 0: l.append((x, gs, h + 9, .85, .55, .25, 15)); s.pudlo(x + d / 2 - 1, gs, h, .6, .6, 7, BIEL, False); s.pudlo(x + d / 2 - 1, gs, h + 7, 1.8, 1.8, 1.3, LAMPA, BIEL, LAMPA)


def wieza_celna(s, x, g, h, lod):
    """Chłodna, prosta, jedyna uczciwa w okolicy: trzon z ośmioma żebrami, talerz odprawy z turkusowym pierścieniem, igła do 720 m."""
    n = (40, 18, 8)[lod]; T = (.05, .66, .90, .85); s.toczona([(96, h, KAMIEN), (96, h + 5, BIEL), (80, h + 6, None)], (x, g, 0), n); s.toczona([(74, h, OKNA), (62, h + 78, BIEL), (61, h + 84, OKNA), (51, h + 185, BIEL), (50, h + 192, OKNA), (45, h + 330, BIEL), (45, h + 338, OKNA), (46, h + 372, BIEL), (52, h + 410, MUSZLA), (84, h + 436, MUSZLA), (112, h + 452, T), (113, h + 460, OKNA), (113, h + 482, BIEL), (110, h + 488, BIEL), (84, h + 500, POSADZKA), (52, h + 501, OKNA), (46, h + 526, BIEL), (30, h + 534, (.21, .24, .27, 0.)), (16, h + 548, (.21, .24, .27, 0.)), (5, h + 600, T), (4.4, h + 612, (.21, .24, .27, 0.)), (1.0, h + 700, None)], (x, g, 0), n)
    if lod < 2:
        for a in np.arange(8) * PI / 4: c, q = math.cos(a), math.sin(a); s.rura([(x + r * c, g + r * q, h + z) for r, z in ((77, 0), (64, 80), (53.5, 188), (47.5, 334), (49, 380), (62, 418), (110, 450))], 3.6, BIEL, (6, 4)[lod])
    if lod == 0:
        for a in np.arange(12) * PI / 6: c, q = math.cos(a), math.sin(a); s.pudlo(x + 97 * c, g + 97 * q, h + 488, 16, 9, 1.2, T if a < 3 else BETON_J, kat=a)
        s.toczona([(114, h + 489, (.55, .60, .62, 0.)), (114.6, h + 492, None)], (x, g, 0), n); T2 = S(0); napis(T2, 'CŁO', 0, 0, 0, 26, (.35, .85, 1.0, .85), 2.0); s.dodaj(T2, (x, g - 114, h + 471)); s.dodaj(T2, (x + 114, g, h + 471), PI / 2); s.dodaj(T2, (x - 114, g, h + 471), -PI / 2)


def latarnia_przemytnika(s, x, g, h, lod):
    """Skręcona: osiemnaście pięter obróconych jedno względem drugiego, na szczycie mosiężna latarnia z ciepłą kabiną."""
    n = (18, 9, 4)[lod]; dz = 504 / n; kw = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)], float); fz = prostokat(2, 2, faza=.34); s.slup(prostokat(212, 212, x, g, faza=26), h, h + 6, KAMIEN, POSADZKA)
    for k in range(n):
        a, b = 1.71 * k / n, 1.71 * (k + 1) / n; r0, r1 = 82 - 42 * k / n, 82 - 42 * (k + 1) / n; z0, z1 = h + 4 + k * dz, h + 4 + (k + 1) * dz; f = lambda r, t: (fz * r) @ obrot(t)[:2, :2].T + (x, g); P = lambda o, z: np.column_stack([o, np.full(len(o), z)])
        s.pasmo(P(f(r0 - 5, a), z0), P(f(r1 - 5, b), z1 - dz * .22), OKNA); s.pasmo(P(f(r1 - 5, b), z1 - dz * .22), P(f(r1 + 2, b), z1 - dz * .16), barwa(CIEPLA, .55) if lod < 2 else SPOD); s.pasmo(P(f(r1 + 2, b), z1 - dz * .16), P(f(r1 + 2, b), z1), ZLOTO if k % 3 == 2 else (.40, .30, .20, 0.)); s.denko(f(r1 + 2, b), z1, (.30, .235, .16, 0.))
        if lod == 0: [s.rura([(*(q0), z0), (*(q1), z1)], 2.0, ZLOTO, 5) for q0, q1 in zip(f(r0 + 1, a)[::2], f(r1 + 1, b)[::2])]
    t = h + 508; m = (28, 14, 7)[lod]; s.toczona([(40, t, (.40, .30, .20, 0.)), (56, t + 14, ZLOTO), (57, t + 20, None)], (x, g, 0), m); s.toczona([(46, t + 18, (1.0, .66, .32, .61)), (46, t + 60, ZLOTO), (58, t + 64, ZLOTO), (57, t + 70, (.38, .24, .10, 0.)), (30, t + 98, (.38, .24, .10, 0.)), (10, t + 118, ZLOTO), (3, t + 130, ZLOTO), (.6, t + 186, None)], (x, g, 0), m)
    if lod < 2: s.toczona([(20, t + 24, (1.0, .74, .42, .85)), (20, t + 56, None)], (x, g, 0), 10); [s.rura([(x + 52 * math.cos(a), g + 52 * math.sin(a), t + 18), (x + 52 * math.cos(a), g + 52 * math.sin(a), t + 64)], 1.8, ZLOTO, 4) for a in np.arange(12) * PI / 6]


def bastion(i, lod=0):
    """i = 0 — zachodni (przęsło 1007), 1 — wschodni (1011), odbity w x."""
    s = S(lod); L = los(1007, i, 3); l, D = [], []
    # Filar styku: pełny przekrój ściany kanału, zachodzi 16 m na sąsiednie przęsło, więc żebro, pomost i pasaż wchodzą w jego bok
    xa, xb = X_STYK - 16, X_STYK + 62; por = (.62, .575, .49, 0.)
    for g0, g1, h0, h1, k in ((-992, -430, H_KANALU, -2020, KAMIEN), (-984, -430, -2020, -236, por), (-1000, -500, -236, -196, BIEL), (-840, -470, -196, -30, por), (-520, 40, -480, 6, por), (-560, -400, -30, 22, BIEL)): s.slup(prostokat(xb - xa, g1 - g0, (xa + xb) / 2, (g0 + g1) / 2, faza=9 if lod == 0 else 0), h0, h1, k, barwa(k, .9))
    if lod < 2:
        for x in (xa + 14, xb - 14): s.pudlo(x, -985, -1980, 5, 5, 1700, CIEPLA if lod == 0 else barwa(CIEPLA, .8), False)
        for h in (-1840, -1500, -1160, -820, -480): s.pudlo((xa + xb) / 2, -985, h, xb - xa + 7, 9, 12, BIEL, KAMIEN, SPOD); s.pudlo((xa + xb) / 2, -986, h - 5, xb - xa + 3, 6, 5, (.05, .62, .85, .85))
    # Głowa filaru wystaje nad pasaż sąsiedniego przęsła, więc z kanału widać ją całą: ta sama fasada co hotele obok, na dachach ogrody
    for g0, g1, h0, h1 in ((-840, -470, -196, -30), (-560, -400, -30, 22)):
        lico(s, xa + 4, xb - 4, g0 - 1.5, h0, h1, 0, lod, L, 32.0, 19.0, 6.0); bok(s, g0 + 5, g1 - 5, xa - 1.5, h0 + (0 if h0 < -100 else 2), h1, 0, lod, L); bok(s, g0 + 5, g1 - 5, xb + 1.5, h0, h1, 0, lod, L, z=1) if h0 > -100 else None
        s.pudlo((xa + xb) / 2, (g0 + g1) / 2, h1 - 1, xb - xa + 13, g1 - g0 + 13, 5, BIEL, POSADZKA, barwa(CIEPLA, .5)); y1 = -565 if h0 < -100 else g1 - 3; _taras_waski(s, xa + 2, xb - 2, g0 + 2, y1, h1 + 4.3, lod, L, l, D)
        for q in np.linspace(g0 + 3, g1 - 3, 5 if h0 < -100 else 3): s.pudlo(xa - 6, q, h0, 9, 7, h1 - h0 + 9, BIEL, BIEL); s.pudlo(xa - 11, q, h0 + 8, 1.4, 2.4, h1 - h0 - 14, CIEPLA if lod == 0 else barwa(CIEPLA, .8), False)      # pylony ze smugą światła, jak żebra kanału
    # Mur przejściowy: przypory co 158 m jak żebra kanału, między nimi tarasy cofające się ku górze
    xw = np.linspace(xb, X_GLOWY, 7); lica = [(-930., 3), (-912., 2), (-892., 1), (-872., 0)]
    for (g, nr) in lica:
        h0, h1 = PASY[nr][0], min(PASY[nr][1], H_POMOST)
        for a, b in zip(xw, xw[1:]): lico(s, a + 9, b - 9, g, h0, h1, nr, lod, L)
        s.pudlo((xb + X_GLOWY) / 2, (g + -640) / 2, h1 - 2, X_GLOWY - xb, -640 - g, 2, POSADZKA if nr < 2 else BETON) if nr else None; gzyms(s, xb, X_GLOWY, g, h1, nr if h1 != H_POMOST else 0, lod)
    for x in xw[:-1] + 0.0:                                                                     # przypory: stopa, dwa skosy, głowica z lampą
        for h0, h1, g0, g1 in ((H_KANALU, -1640, -986, -962), (-1640, -1100, -962, -944), (-1100, -560, -944, -924), (-560, H_POMOST + 14, -924, -902)):
            y = -640.0; P = np.array([(x - 9, g0, h0), (x + 9, g0, h0), (x + 9, g1, h1), (x - 9, g1, h1)]); nr = 3 if h0 < -1700 else 2 if h0 < -1200 else 1 if h0 < -600 else 0; k = PASY[nr][3]; s.cz([P], k); s.cz([[(x + 9, g0, h0), (x + 9, y, h0), (x + 9, y, h1), (x + 9, g1, h1)]], barwa(k, .85)); s.cz([[(x - 9, y, h0), (x - 9, g0, h0), (x - 9, g1, h1), (x - 9, y, h1)]], barwa(k, .85)); s.cz([[(x - 9, g1, h1), (x + 9, g1, h1), (x + 9, y, h1), (x - 9, y, h1)]], k)
            if lod == 0: d = 1.2; s.cz([[(x - 1.6, g0 - d, h0 + 20), (x + 1.6, g0 - d, h0 + 20), (x + 1.6, g1 - d, h1 - 24), (x - 1.6, g1 - d, h1 - 24)]], PASY[nr][4])
    # Nad pomostem: esplanada, trzy tarasy hotelowe, taras na wysokości grobli
    s.pudlo((xb + X_GLOWY) / 2, -745, H_POMOST - 14, X_GLOWY - xb, 330, 14, BIEL, POSADZKA, SPOD); _taras_na_dachu(s, xb + 2, X_GLOWY - 2, -890, -640, H_POMOST + .4, lod, L, i, l, D)
    for j, (g, h0, h1) in enumerate(((-634., H_POMOST, -132.), (-592., -132., -60.), (-552., -60., 12.))):
        lico(s, xb, X_GLOWY, g, h0, h1, 0, lod, L, pietro=24.0 if lod == 0 else 36.0, przeslo=19.0, gleb=7.0); s.pudlo((xb + X_GLOWY) / 2, g + 22, h1 - 1, X_GLOWY - xb, 60, 1.6, BIEL, POSADZKA, SPOD); s.pudlo((xb + X_GLOWY) / 2, g - 6, h1 - 5, X_GLOWY - xb, 6, 5.6, BIEL, KRZEW if lod == 0 else BIEL, barwa(CIEPLA, .5)); _taras_waski(s, xb + 3, X_GLOWY - 3, g - 2, g + (39 if j == 0 else 37), h1 + .8 if j < 2 else 15.4, lod, L, l, D)
    _taras_waski(s, xb + 3, X_GLOWY - 3, -510, -430, 15.4, lod, L, l, D)
    s.pudlo((xb + X_GLOWY) / 2, -490, 10, X_GLOWY - xb, 128, 5, BIEL, POSADZKA); s.pudlo((xb + X_GLOWY) / 2, -490, -480, X_GLOWY - xb, 126, 490, KAMIEN, False)
    # Głowica: cztery bryły jak cztery mury, gzymsy na wysokości półek; górna cofnięta ma taras z ogrodem
    cof = (0., 0., 0., 0.); x0, x1 = X_GLOWY, X_UJSCIA
    for nr, (h0, h1, sc, ok, li, _, _) in enumerate(PASY):
        g = G0 + 11 - 2.5 * nr; ht = min(h1, H_POMOST)
        lico(s, x0 + 9, x1 - 9, g, h0, ht, nr, lod, L); bok(s, g + 9, -640 if nr == 0 else -840, x0, h0, ht, nr, lod, L)
        for x in (x0 + 2, x1 - 2): s.slup(prostokat(26, 30, x, g + 5, faza=6 if lod == 0 else 0), h0, ht, ok, ok)      # narożne pylony
        gzyms(s, x0 - 12, x1 + 12, g, ht, nr, lod); s.cz([[(x0, g + 6, ht - .5), (x1, g + 6, ht - .5), (x1, -640, ht - .5), (x0, -640, ht - .5)]], POSADZKA)
    s.pudlo((x0 + x1) / 2, (G0 + G_TARAS) / 2, H_POMOST - 10, x1 - x0, G_TARAS - G0, 10, BIEL, POSADZKA, SPOD); _taras_na_dachu(s, x0 + 4, x1 - 4, G0 + 6, G_TARAS - 4, H_POMOST + .4, lod, L, i, l, D)
    lico(s, x0 + 8, x1 - 8, G_TARAS, H_POMOST, M.GORA - 9, 0, lod, L, 32.0); bok(s, G_TARAS + 8, G_TYL - 6, x0, -20 if lod < 2 else -20, M.GORA - 9, 0, lod, L); s.cz([[(x0, -440, -480), (x0, -640, -480), (x0, -640, -20), (x0, -440, -20)][::-1]], KAMIEN)
    for x in (x0 + 2, x1 - 2): s.slup(prostokat(26, 30, x, G_TARAS + 5, faza=6 if lod == 0 else 0), H_POMOST, M.GORA - 6, BIEL, BIEL)
    # Plecy górnego muru między kanałem a tarasem: z esplanady widać je od zachodu, więc dostają tę samą fasadę, narożnik i łuk
    xk = 6574.0; bok(s, G0 + 18, G_TARAS + 6, xk, H_POMOST, M.GORA - 9, 0, lod, L); s.pudlo(xk + 18, (G0 + G_TARAS) / 2, M.GORA - 9, 44, G_TARAS - G0 + 6, 9, BIEL, KAMIEN, CICHA); s.pudlo(xk - 5, (G0 + G_TARAS) / 2, M.GORA - 13, 2, G_TARAS - G0 + 4, 4, CIEPLA, dol=CICHA)
    s.slup(prostokat(52, 26, xk + 20, G0 + 12, faza=6 if lod == 0 else 0), H_POMOST, M.GORA - 8, BIEL, BIEL); s.pudlo(xk + 20, G0 - 2.2, H_POMOST + 12, 5, 2, 190, CIEPLA, dol=CICHA) if lod < 2 else None
    s.pudlo((x0 + x1) / 2, (G_TARAS + G_TYL) / 2, M.GORA - 9, x1 - x0 + 22, G_TYL - G_TARAS + 24, 9, BIEL, KAMIEN, CICHA); s.pudlo((x0 + x1) / 2, G_TARAS - 11.5, M.GORA - 13, x1 - x0 + 20, 2, 4, CIEPLA, dol=CICHA); s.cz([[(x1, G_TYL + 12, -60), (x0, G_TYL + 12, -60), (x0, G_TYL + 12, M.GORA - 9), (x1, G_TYL + 12, M.GORA - 9)]], KAMIEN)
    h = M.GORA; _taras_na_dachu(s, x0, x1, G_TARAS, G_TYL, h + .5, lod, L, i, l, D); xs = (x0 + x1) / 2
    for y, r, k in ((-90, 62, 0), (-250, 44, 1)): o = owal(r * 2.6, r * 1.7, (28, 14, 8)[lod], xs + 40 * (1 - 2 * k), y, 2.4); s.slup(odsun(o, 5), h, h + 2, BIEL, BIEL); s.denko(o, h + 2.4, BASEN)
    for j, (x, y) in enumerate(((xs - 130, -590), (xs - 20, -590), (xs + 90, -590))): s.toczona([(40, h, KAMIEN), (40, h + 2.6, (.17, .18, .19, 0.)), (29, h + 2.7, (.06, .70, .82, .85)), (27, h + 2.8, (.17, .18, .19, 0.)), (.1, h + 2.8, None)], (x, y, 0), (24, 12, 6)[lod])      # lądowiska promów
    for j in range(5 if lod < 2 else 2):                                                        # niska zabudowa pod wieżą
        x = x0 + 48 + j * (82 if lod < 2 else 220); o = owal(64, 46, (20, 10, 5)[lod], x, -14, 2.6)
        for q in range(2 + j % 3): warstwa(s, odsun(o, -2.5 * q) if lod == 0 else o, h + 1 + q * 14, 14, 4.0, lod=lod); s.denko(odsun(o, -2.5 * q) if lod == 0 else o, h + 15 + q * 14, TRAWA if q == 1 + j % 3 else POSADZKA)
    (wieza_celna, latarnia_przemytnika)[i](s, xs, -420, h, lod)
    wielki_luk(s, xs, G0 + 11, H_POMOST - 292, 0, lod, L, 120, 176); wielki_luk(s, xs - 60, G0 + 11 - 5, -1420, 2, lod, L)
    # Schodkowy przekrój półek od strony kanału
    dx = lambda q: U.ZAPAD['a'] * math.sqrt(q * q - ((M.G_CIECIA - U.ZAPAD['g']) / U.ZAPAD['b']) ** 2); kr = [X_UJSCIA] + [X_SR - dx(M.PIETRA[w][0] - .03) for w in (1, 2, 3)]
    for w in range(1, 4):
        a, b = kr[w - 1], kr[w]
        for nr in range(w, 4): h0, h1 = PASY[nr][0], PASY[nr][1]; lico(s, a + (10 if w == 1 else 2), b - 9, G0 + 9 - 2.5 * nr, h0, h1 - 2, nr, lod, L); gzyms(s, a - 2, b + 8, G0 + 9 - 2.5 * nr, h1, nr, lod); s.slup(prostokat(24, 28, b - 2, G0 + 13 - 2.5 * nr, faza=5 if lod == 0 else 0), h0, h1, PASY[nr][3], PASY[nr][3])
        z = PASY[w][1]
        for q_, nr in ((.30, w), (.72, w + 1)) if w < 3 else ((.5, 3),): wielki_luk(s, a + (b - a) * q_, G0 + 9 - 2.5 * nr, PASY[nr][0] + (PASY[nr][1] - PASY[nr][0]) * (.36 if nr < 3 else .30) + 1.2, nr, lod, L)
        if lod == 0: s.toczona([(30, z - 15, PASY[w][3]), (34, z + 1, BIEL if w < 2 else BETON_J), (32, z + 1, POSADZKA), (18, z + 2, SALA), (17, z + 12, PASY[w][3]), (24, z + 13, PASY[w][4]), (24, z + 14.6, PASY[w][3]), (4, z + 24, PASY[w][3]), (.4, z + 42, None)], (b - 26, G0 + 16, 0), 18, dno=SPOD)      # wieżyczka na cyplu półki
    def tlo(P, N):
        h_ = P[:, 2]; c = np.where((h_ > -575)[:, None], M.ZLOTE, np.where((h_ > -1115)[:, None], M.BURSZTYN, np.where((h_ > -1655)[:, None], (1.0, .34, .12), (1.0, .14, .30)))); g_ = np.array([-560., -1100., -1640., H_POMOST, M.GORA]); d = np.min(np.abs(h_[:, None] + 21 - g_[None]) + 400 * (h_[:, None] + 21 > g_[None]), 1); pion = 1 - np.abs(N[:, 2]); ta = np.where((N[:, 2] > .8) & (np.min(np.abs(h_[:, None] - np.array([H_POMOST, M.GORA])), 1) < 2.5), .30 if lod else 0, 0); st = np.min(np.where(h_[:, None] >= g_[None] - .5, h_[:, None] - g_[None], 1e3), 1); return ((.05 + ta + .75 * np.exp(-d / 26) * pion + .40 * np.exp(-st / 15) * pion + np.where(N[:, 2] < -.5, .35, 0)) * np.where(h_ > M.GORA + 20, .35, 1))[:, None] * c
    swiec(s, np.array(l) if l else [], 4.0, tlo); d = np.concatenate(D) if D else np.zeros((0, 3))
    if i: w = S(lod); w.dodaj(s, (2 * X_SR, 0, 0), lustro=True); s = w; d = d * (-1, 1, 1) + (2 * X_SR, 0, 0) if len(d) else d
    return (s, drzewa_na(d[:, :2], d[:, 2], 61 + i, (9, 16))) if lod == 0 and len(d) else s
