# ŁĄCZNICE · bryły: dworce po stronie planety i dźwigar szyny łącznicy. Część jest prosta, w osi szyny małego pasa (x −946…946 wzdłuż, y = 0 i
# z = 0 to oś pasa; wierzch klingi z −263, brzuch −386), gnie ją gra. Skrajnia |y| ≤ 300, z −250…+300 jest wolna na wylot: statki przelatują
# przez dworzec. Drogę liczy `lacznice.py`.
#
#   odmiana(srodek, k)   k — numer przęsła od środka dworca; ODMIANY[klucz]() → część
#       dworzec_ogrody (217)     pierścień z ogrodami: złoty krąg wokół szyny, po bokach dwie łodzie z gajem pod szkłem, pod nimi mieszkania
#       dworzec_towarowy (452)   dwa jarzma z miedzianymi uzwojeniami, suwnica nad torem, place kontenerów, wachlarz żagli radiatorów
#       dworzec_maszt (575)      płetwa-maszt 1500 m obok szyny, harfa lin do szyny na ±5 przęseł, hale peronów jak soczewki
#       dzwigar                  kil pod szyną i para niskich sierpów z linią światła po czubkach (styl wirażu)
#       liny±2…±5 (575)          dźwigar z odcinkami lin masztu i ich kotwami
#   Dworzec zajmuje przęsła k = −1, 0, 1 (część ma ±2838 m), więc dla k = ±1 odmiana to None. Przy k = ±20…±23 stoi konstrukcja pasa dolnego.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
import powrot_narz as N
from siatki import K, V3
from barwy import *

KROK = 1891.96
POL = 1.5 * KROK                                     # połowa długości dworca
SKR = (300.0, -250.0, 300.0)
Y_MASZTU, Z_MASZTU = 520.0, 1500.0                   # maszt dworca 575 stoi obok szyny, od strony toru: liny nie przecinają skrajni
Y_KOTWI, Z_KOTWI = 372.0, -292.0                     # kotwy lin na wysięgnikach dźwigara
LINY = (2, 3, 4, 5)


# ── Dźwigar ──
def kil(x0=-946.0, x1=946.0, gl=-476.0):
    P = np.array(((-58, -372), (-34, gl + 8), (-8, gl), (-6, gl + 5), (6, gl + 5), (8, gl), (34, gl + 8), (58, -372)), float); cz = max(1, round(6 * (x1 - x0) / 1892))
    R.wyciag(P, [R.panele(GLEBIA, cz, .2, 2.0, CIEMNY, 41), GRA, GRA, K(NITKA), GRA, GRA, R.panele(GLEBIA, cz, .2, 2.0, CIEMNY, 42)], x0, x1, domkniety=False)


SI_YZ = ((30, -430), (190, -520), (360, -470), (455, -270), (492, 40), (470, 330), (440, 452))
SI_X = (-70, -56, -30, 6, 50, 100, 150)
def sierp(zn, x=0.0, n=20, sk=1.0):
    C = R.krzywa(np.column_stack([np.array(SI_X) * sk + x, np.array(SI_YZ) * (zn * (1 if sk == 1 else 1), 1)]), n); t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, 7); ci = R.wart(s, (210, 150, 118, 104, 90, 60, 10), t) * sk; gr = R.wart(s, (34, 30, 28, 26, 22, 14, 3), t)
    N.ostrze(C, ci, gr, (.2, 1.1), None, KOSC, mos_od=.2, gora=(0, -zn, .4), jasne_od=.42, ciemny=K(RAMIE, 1.1)); return C


def linie(x0=-946.0, x1=946.0):
    cz = (SI_YZ[-1][0], SI_YZ[-1][1] - 6)
    for zn in (-1, 1):
        for dz, r, m in ((0, 3.6, GRA), (3.4, 2.6, NITKA)): N.lina(np.linspace(x0, x1, 3), zn * cz[0], cz[1] + dz, r, m, 5)


def dzwigar_bryla():
    kil(); linie()
    for zn in (-1, 1):
        C = sierp(zn); R.toczenie(V3(C[-1][0] - 30, C[-1][1], C[-1][2] - 6), (1, 0, 0), [(0, 0, PORC), (0, 4, PORC), (14, 8, PORC), (26, 9, GRA), (28, 8, LAMPKA), (32, 8, GRA), (34, 9, PORC), (60, 4, PORC), (60, 0, PORC)], PORC, 8)
        pass
    for x in (-473, 473): R.pudlo(x, 0, -420, 60, 110, 44, GLEBIA, 6); R.pudlo(x, 0, -380, 66, 118, 5, MOS, 1)


def dzwigar():
    dzwigar_bryla(); return R.czesc('Łącznica · dźwigar', 'przeslo')


# ── Liny masztu (dworzec 575) ──
def _lina(j, x0, x1, k=0, n=9):
    """Odcinek liny od czubka masztu do kotwy na przęśle `j`, w układzie przęsła `k`, między x0 i x1 tego przęsła. Lina jest prosta w przestrzeni,
    a szyna odchodzi od prostej, więc w układzie szyny lina lekko się wygina: poprawka z `lacznice.poza`."""
    import lacznice
    zn = 1 if j > 0 else -1; T = V3(0, Y_MASZTU, Z_MASZTU - 30); y0, z0 = lacznice.poza(0.0); ya, za = lacznice.poza(j * KROK); A = V3(j * KROK, Y_KOTWI + ya - y0, Z_KOTWI + za - z0)
    xs = np.linspace(x0, x1, n) + k * KROK; t = np.clip(xs / A[0], 0, 1); Pw = T + (A - T) * t[:, None]; yr, zr = lacznice.poza(xs); P = np.column_stack([xs - k * KROK, Pw[:, 1] - (yr - y0), Pw[:, 2] - (zr - z0)])
    return P[(xs * zn >= -1e-6) & (xs * zn <= abs(A[0]) + 1e-6)]


def liny(k):
    """Dźwigar przęsła `k` (±2…±5) dworca 575 z linami, które nad nim przechodzą albo się na nim kotwią."""
    def buduj():
        dzwigar_bryla(); zn = 1 if k > 0 else -1
        for j in LINY:
            if j < abs(k): continue
            P = _lina(zn * j, -945.6, 945.6, k)
            if len(P) > 1: R.rura(P, 4.2 if j % 2 else 3.4, SAT if j % 2 else NITKA, 5, (False, False))
            if j == abs(k):                                                  # kotew na wysięgniku z kila, poza skrajnią
                a = V3(0, Y_KOTWI, Z_KOTWI); N.listwa([V3(0, 40, -440), V3(0, 240, -400), a - V3(0, 0, 14)], (70, 50, 40), (26, 20, 16), RAMIE, MOS, n=6); N.kotew(a, P[-2] - P[-1] if zn > 0 else P[1] - P[0], 5); N.kula_swiatla(a + V3(0, 26, 6), 3.4)
        return R.czesc(f'Łącznica · dźwigar z linami {k:+d}', 'przeslo')
    return buduj


# ── Wspólne części dworców ──
def hala(zn, x0, x1, m=PORC, okna=True, y0=318.0, szer=210.0, z=-262.0):
    """Hala peronu obok szyny: długa soczewka z pasem szkła, od strony toru otwarta krawędź peronu z listwą światła."""
    y = lambda q: zn * (y0 + q); Pk = np.array(((y(0), z), (y(0), z + 8), (y(26), z + 8), (y(30), z + 70), (y(70), z + 104), (y(szer - 50), z + 96), (y(szer), z + 30), (y(szer - 12), z - 40), (y(szer * .5), z - 92), (y(18), z - 60)), float)
    M = [K(NITKA), w.slab, w.glazing, R.panele(m, 14, .04, 1.6, GRA, 3), R.panele(m, 14, .04, 1.6, GRA, 4), w.glazing, R.panele(KOSC, 10, .05, 1.6, GRA, 5), R.panele(GLEBIA, 8, .2, 2.0, CIEMNY, 6), R.panele(GLEBIA, 8, .2, 2.0, CIEMNY, 7), GRA]
    R.wyciag(Pk if zn > 0 else Pk[::-1], M if zn > 0 else M[-2::-1] + [M[-1]], x0, x1, konce=m)
    for xx in np.linspace(x0 + 120, x1 - 120, 5): N.listwa([V3(xx, zn * 40, -440), V3(xx, zn * 200, -470), V3(xx, y(szer * .5), z - 90)], (80, 60, 70), (30, 24, 22), RAMIE, MOS, n=6)


def kadlub_ogrodu(G, Z, rng, zn, x0, x1, y0=330.0, szer=300.0, z=-262.0, pieter=3):
    """Łódź z gajem pod szklanym ostrołukiem, pod pokładem piętra mieszkań coraz węższe (odwrócony ziggurat Grzbietu)."""
    a, b = sorted((zn * y0, zn * (y0 + szer)))
    for i in range(pieter):
        p, q, c, d = x0 + i * 70, x1 - i * 70, a + i * 26 * (zn < 0) + i * 8, b - i * 26 * (zn > 0) - i * 8; zg, zd = z - i * 80, z - (i + 1) * 80
        pl = np.array([(p, c + 30), (p + 30, c), (q - 30, c), (q, c + 30), (q, d - 30), (q - 30, d), (p + 30, d), (p, d - 30)]); G.fasada(pl, zd, zg, True); G.gzyms(pl, zg - 8, 8, 8, G.porcelana, True); G.plyta(pl, zd, G.tytan, True); G.pilastry(pl, zd, zg - 8, 70, 4, 5, G.perla, True, dol=True)
        if i == 0: G.plyta(pl, zg, G.lupek)
    sr = (a + b) / 2; G.gaj(x0 + 30, x1 - 30, a + 14, b - 14, z + .4, rng, 30, (16, 38), kwiaty=.05, mix='taras', grunt=None); Z.zwisy([(x0 + 40, b + 9.5 if zn > 0 else a - 9.5), (x1 - 40, b + 9.5 if zn > 0 else a - 9.5)][::zn], z + 1.5, (12, 30))
    p = G.ostroluk(sr, z + 3, szer / 2 - 4, 86, 10); xs = np.linspace(x0 + 30, x1 - 30, round((x1 - x0) / 76) + 1); G.zebra(p, xs[::3], 12, 8, G.porcelana, False, True); G.zebra(p, [q for i, q in enumerate(xs) if i % 3], 4, 4.4, G.mosiadz); G.szyby_luku(p, xs, (sr, z)); G.pudla([(x0 + 30, x1 - 30, sr - 2, sr + 2, z + 86, z + 90)], G.mosiadz)
    G.pudla([(x0, x1, zn * y0 - (0 if zn > 0 else 3), zn * y0 + (3 if zn > 0 else 0), z + 1, z + 4)], G.listwa, 'd')


# ── Dworzec 217: pierścień z ogrodami ──
def dworzec_ogrody():
    import o_grzbiet_narz as G, zielen as Z
    rng = np.random.default_rng(217); kil(-POL, POL); linie(-POL, -1250); linie(1250, POL)
    c = V3(0, 0, 150); r = 1060.0                                            # złoty krąg: porcelana na zewnątrz, ciepłe światło od środka
    R.toczenie(c - V3(70, 0, 0), (1, 0, 0), [(0, r - 80, G.porcelana), (0, r + 20, G.porcelana), (36, r + 62, G.perla), (104, r + 62, G.porcelana), (140, r + 20, G.porcelana), (140, r - 80, G.mosiadz), (118, r - 100, G.listwa), (22, r - 100, G.mosiadz), (0, r - 80, G.porcelana)], G.porcelana, 72, 24)
    for a in np.radians(np.arange(0, 360, 15)):                               # pawilony na kręgu: okna i światła pozycyjne
        d = V3(0, math.cos(a), math.sin(a)); p = c + d * (r + 62); R.toczenie(p - d * 4, d, [(0, 0, G.perla), (0, 30, G.perla), (10, 30, w.glazing), (26, 26, G.porcelana), (34, 12, G.mosiadz), (36, 0, G.mosiadz)], G.perla, 8)
    for a in (35, 145, 215, 325):                                             # cztery ramiona od kręgu do hal: poza skrajnią
        q = math.radians(a); d = V3(0, math.cos(q), math.sin(q)); zn = 1 if math.cos(q) > 0 else -1; N.listwa([c + d * (r - 90), c + d * 620 + V3(0, 0, -40), V3(0, zn * 470, 110 if math.sin(q) > 0 else -330)], (150, 100, 130), (46, 34, 40), G.perla, G.mosiadz, n=10)
    for zn in (-1, 1):
        kadlub_ogrodu(G, Z, rng, zn, -1250, -150); kadlub_ogrodu(G, Z, rng, zn, 150, 1250)
        for xx in (-1250, 1250): C = sierp(zn, xx)
        G.pudla([(-150, 150, zn * 330 - (0 if zn > 0 else 300), zn * 330 + (300 if zn > 0 else 0), -270, -262)], G.lupek); G.walec(0, zn * 480, -262, -150, 90, G.porcelana, 20); G.walec(0, zn * 480, -150, 60, 70, w.glazing, 18); G.walec(0, zn * 480, 60, 84, 84, G.porcelana, 20, 30); G.walec(0, zn * 480, 84, 200, 6, G.mosiadz, 6, 1)
    G.drzewa(np.array([-80, 80, -80, 80.0]), np.array([420, 420, -420, -420.0]), -261, 22, 46, rng, 'gesta', None, .2, 'aleja')
    return R.czesc('Łącznica · dworzec z ogrodami', 'wyroznione')


# ── Dworzec 452: towarowy ──
def jarzmo(B, x, r0=560.0, r1=690.0, hx=100.0):
    """Jarzmo C pod szyną: półpierścień z miedzianymi uzwojeniami, rogi kończą się obok skrajni."""
    c = V3(x, 0, -150); luk = lambda a, b: (math.radians(a), math.radians(b)); POLE = (.10, .72, .95, 1.0)
    pr = [(-hx, r0 + 10, B.BIEL), (-hx, r1 - 16, B.BIEL), (-hx + 18, r1, B.BIEL), (hx - 18, r1, B.BIEL), (hx, r1 - 16, B.BIEL), (hx, r0 + 10, B.TYTAN), (hx - 14, r0, B.GRAFIT), (26, r0, B.GRAFIT), (22, r0 + 8, POLE), (-22, r0 + 8, B.GRAFIT), (-26, r0, B.GRAFIT), (-hx + 14, r0, B.TYTAN), (-hx, r0 + 10, B.BIEL)]
    R.toczenie(c, (1, 0, 0), pr, B.BIEL, 48, 24, luk(58, 302))
    for a in (58, 302):
        q = math.radians(a); d = V3(0, -math.sin(q), math.cos(q)); pts = np.array([c + V3(xx, 0, 0) + d * rr for xx, rr, _ in pr[:-1]]); R.zaslepka(pts, B.TYTAN, (np.cross(pts[1] - pts[0], pts[2] - pts[1]) @ np.cross(d, V3(1, 0, 0))) * (1 if a == 58 else -1) > 0); N.kula_swiatla(c + d * (r0 + r1) / 2 + d * 0 + V3(0, 0, 20), 7, B.CZERWONE)
    for a0, a1, k in ((70, 96, 9), (110, 134, 8), (150, 210, 20), (226, 250, 8), (264, 290, 9)):
        for i in range(k):
            b0 = a0 + (a1 - a0) * i / k; b1 = a0 + (a1 - a0) * (i + .82) / k; m = (B.MIEDZ, B.MIEDZ_C, B.MIEDZ_J)[i % 3]; R.toczenie(c, (1, 0, 0), [(-hx - 7, r0 + 16, m), (-hx - 7, r1 - 12, m), (-hx + 16, r1 + 8, m), (hx - 16, r1 + 8, m), (hx + 7, r1 - 12, m), (hx + 7, r0 + 16, m)], m, 3, 40, luk(b0, b1))


def dworzec_towarowy():
    import o_akcelerator_bryly as B
    STAL = w.nowy_kolor('AF • suwnica dworca', (.105, .122, .138)); rng = np.random.default_rng(452); kil(-POL, POL, -520.0); linie(-POL, -1700); linie(1700, POL)
    for x in (-820, 820): jarzmo(B, x)
    for zn in (-1, 1):                                                       # place kontenerów po obu stronach szyny, na pokładach hal
        hala(zn, -1650, 1650, B.BIEL, szer=330.0)
        for xx in np.arange(-1560, 1561, 62.0):
            if abs(abs(xx) - 820) < 130 or rng.random() < .22: continue
            for rz in range(2):
                h = int(rng.integers(1, 5)); yy = zn * (440 + rz * 74); m = (B.MIEDZ_C, B.BIEL_C, B.POPIEL, B.KOSC, B.MOSIADZ)[int(rng.integers(0, 5))]; R.pudlo(xx, yy, -158, 54, 60, h * 22.0, m, 1.5)
        # suwnica: dwie kratowe belki nad torem (ponad skrajnią) na czterech bramach, na nich wózki z ładunkiem
        g = 430.0
        for dy in (350, 610):
            N.listwa([V3(-1600, zn * dy, g), V3(1600, zn * dy, g)], 30, 24, STAL, B.MOSIADZ, os=(0, 0, 1)); N.listwa([V3(-1600, zn * dy, g + 60), V3(1600, zn * dy, g + 60)], 22, 18, STAL, None, os=(0, 0, 1))
            for i in range(32): xa, xb = -1600 + i * 100, -1500 + i * 100; R.rura([V3(xa, zn * dy, g + (0 if i % 2 else 60)), V3(xb, zn * dy, g + (60 if i % 2 else 0))], 5, STAL, 4, (False, False))
        for xx in (-1580, -400, 400, 1580):
            for dy in (350, 610): N.listwa([V3(xx, zn * dy, -160), V3(xx, zn * dy, g)], 36, 26, STAL, B.MOSIADZ)
            R.rura([V3(xx, zn * 350, g + 60), V3(xx, zn * 610, g + 60)], 7, STAL, 5)
        for xx in (-1100, 240, 1250): R.pudlo(xx, zn * 480, g + 62, 90, 300, 26, B.MOSIADZ, 4); R.pudlo(xx, zn * 480, g - 60, 54, 60, 44, B.MIEDZ_C, 1.5); [R.rura([V3(xx + d, zn * 480, g + 62), V3(xx + d, zn * 480, g - 16)], 1.6, STAL, 4, (False, False)) for d in (-20, 20)]; R.pudlo(xx, zn * 480, g + 88, 40, 40, 8, B.BURSZTYN, 2)
    # wachlarz żagli radiatorów: z piasty nad jarzmami, od planety; z daleka czyta się jak rozłożony wachlarz, krawędzie żarzą się bursztynem
    hub = V3(0, -700, 250); R.toczenie(hub - V3(110, 0, 0), (1, 0, 0), [(0, 0, B.TYTAN), (0, 60, B.TYTAN), (30, 90, B.BIEL), (190, 90, B.BIEL), (220, 60, B.TYTAN), (220, 0, B.TYTAN)], B.BIEL, 16)
    for zn in (-1, 1): N.listwa([V3(zn * 60, -330, -230), V3(zn * 80, -560, 40), hub + V3(zn * 70, 40, -40)], (90, 70, 80), (40, 30, 34), STAL, B.MOSIADZ, n=8)
    for i in range(9):
        a = math.radians(-64 + i * 16); d = V3(math.sin(a), -.18, math.cos(a)); d /= np.linalg.norm(d); t = np.cross(d, V3(0, 1, 0)); t /= np.linalg.norm(t); L1 = 1280.0 - 190 * abs(i - 4) ** .9
        q = [hub + d * 100 - t * 14, hub + d * 100 + t * 14, hub + d * L1 + t * 95, hub + d * (L1 + 60), hub + d * L1 - t * 95]; R.dodaj(q, [(0, 1, 2, 3), (0, 3, 4, -1)], K(B.BIEL_C if i % 2 else B.POPIEL), None, 1); R.dodaj([p + V3(0, .5, 0) for p in q[::-1]], [(0, 1, 2, 3), (0, 3, 4, -1)], K(B.TYTAN), None, 1)
        R.rura([q[1], q[2], q[3], q[4], q[0]], 4.5, B.BURSZTYN, 4, (False, False)); R.rura([hub + d * 90, hub + d * (L1 + 40)], 7, B.MIEDZ, 5, (False, False))
    for xx, h in ((-1480, 520), (1480, 640)):                                # kominy chłodni z czerwonym światłem
        R.toczenie(V3(xx, -760, -160), (0, 0, 1), [(0, 0, B.BIEL), (0, 70, B.BIEL), (h * .5, 46, B.BIEL_C), (h * .94, 52, B.BIEL), (h * .96, 56, B.CZERWONE), (h, 56, B.TYTAN), (h, 44, B.GRAFIT), (h - 30, 40, B.GRAFIT), (h - 30, 0, B.GRAFIT)], B.BIEL, 14); R.pudlo(xx, -640, -200, 120, 260, 30, B.POPIEL, 6)
    return R.czesc('Łącznica · dworzec towarowy', 'wyroznione')


# ── Dworzec 575: maszt z olinowaniem ──
def dworzec_maszt():
    kil(-POL, POL); linie(-POL, -1300); linie(1300, POL)
    for zn in (-1, 1):
        hala(zn, -1200, 1200, PORC, szer=230.0)
        for xx in (-1300, 1300): sierp(zn, xx)
    # maszt: płetwa od kila pod halą do czubka 1500 m nad szyną, z oknami załogi, windą i przeciwwagą pod spodem
    P = np.array(((-190, Y_MASZTU - 120, -1010), (-150, Y_MASZTU - 30, -700), (-90, Y_MASZTU + 30, -200), (-30, Y_MASZTU + 50, 300), (30, Y_MASZTU + 40, 800), (90, Y_MASZTU + 10, 1250), (130, Y_MASZTU, Z_MASZTU)), float)
    n = 44; t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, len(P)); C = R.krzywa(P, n); ci = R.wart(s, (60, 420, 520, 440, 330, 190, 24), t); gr = R.wart(s, (20, 84, 100, 86, 64, 40, 6), t)
    U, Nn = N.ostrze(C, ci, gr, (.12, 1.1), (.3, .86), KOSC, mos_od=.06, gora=(0, -1, .1)); N.detal(C, ci, gr, U, Nn, .28, .92, 5, grupy=(.18, .50, .80), pieter=6)
    R.toczenie(C[-1] + V3(-70, 0, -24), (1, 0, 0), [(0, 0, PORC), (0, 8, PORC), (24, 16, PORC), (50, 20, PORC), (62, 21, GRA), (64, 19, LAMPKA), (72, 19, GRA), (74, 21, PORC), (100, 18, PORC), (140, 8, PORC), (140, 0, PORC)], PORC, 12, 30)
    R.toczenie(C[-1] + V3(0, 0, -6), (.06, 0, 1), [(0, 7, GRA), (20, 6, MOS), (24, 4.5, LAMPKA), (40, 4, GRA), (42, 2, GRA), (150, .7, GRA)], GRA, 8)
    for j in LINY:                                                           # harfa: liny do szyny na ±5 przęseł; tu ich odcinki nad dworcem
        for zn in (-1, 1): R.rura(_lina(zn * j, min(0, zn * POL), max(0, zn * POL)), 4.2 if j % 2 else 3.4, SAT if j % 2 else NITKA, 5, (False, False))
    for xx in (-560, 560):                                                   # rozpory od masztu do hali i przeciwwaga
        N.listwa([V3(xx, 420, -180), V3(xx * .5, 500, 120), V3(xx * .12, Y_MASZTU + 30, 420)], (70, 50, 60), (26, 20, 22), RAMIE, MOS, n=8)
    R.toczenie(V3(-190, Y_MASZTU - 120, -1010), (0, 0, -1), [(0, 12, GRA), (20, 46, MOS), (30, 50, PORC), (120, 44, PORC), (150, 20, MOS), (170, 8, LAMPKA), (180, 0, GRA)], PORC, 14)
    # oko w maszcie: stacja z pierścieniem światła, przez nią przechodzi winda
    i = int(.62 * n); R.toczenie(C[i] + V3(0, -70, 0), (0, 1, 0), [(0, 0, PORC), (0, 50, PORC), (14, 70, MOS), (20, 70, GRA), (22, 62, LAMPKA), (30, 62, GRA), (32, 70, PORC), (50, 60, PORC), (56, 0, PORC)], PORC, 20)
    return R.czesc('Łącznica · dworzec z masztem', 'wyroznione')


# ── Umowa z eksportem ──
DWORCE = {217: 'dworzec_ogrody', 452: 'dworzec_towarowy', 575: 'dworzec_maszt'}
def odmiana(srodek, k):
    """Klucz części dla przęsła `k` od środka dworca `srodek` (0 — dworzec, ±1 — jego skrzydła w tej samej części, ±20…±23 — przy dolnym pasie)."""
    if k == 0: return DWORCE[srodek]
    if abs(k) == 1 or abs(k) >= 20: return None
    return f'liny{k:+d}' if srodek == 575 and abs(k) <= LINY[-1] else 'dzwigar'


ODMIANY = {'dzwigar': dzwigar, 'dworzec_ogrody': dworzec_ogrody, 'dworzec_towarowy': dworzec_towarowy, 'dworzec_maszt': dworzec_maszt, **{f'liny{k:+d}': liny(k) for k in (-5, -4, -3, -2, 2, 3, 4, 5)}}
