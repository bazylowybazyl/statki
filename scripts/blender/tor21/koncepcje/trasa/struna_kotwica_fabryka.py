# KOTWICA KU FABRYCE (przęsła 397 i 509): tytan i miedź. Ten sam szkielet co kotwica miejska, ale budowla jest wielkim transformatorem:
# cięciwa niesie prąd, a tu oddaje go do szyn pasa fabrycznego. Blok i filar między pasami to kolumny rdzenia z miedzianymi
# uzwojeniami, spina je jarzmo z blach — brama techniczna nad pasem zewnętrznym — a nad pasem głównym wisi ramię z sygnałami.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
import o_struna as S
import struna_bryly as B
import struna_kotwica as KT
from siatki import K, V3
from barwy import *
from struna_kotwica import XA, XZ, XF, GR_F, Y_KOS, Y_TOR, SC, przekroj, sciana, zebro, szyb

# Barwy pasa fabrycznego (te same wartości co osłony i miedź jarzm)
BIEL = w.nowy_kolor('Kotwica • osłona biała', (.77, .755, .715))
BIEL_C = w.nowy_kolor('Kotwica • osłona chłodna', (.58, .61, .63))
POPIEL = w.nowy_kolor('Kotwica • popiel', (.335, .355, .37))
TYTAN = w.nowy_kolor('Kotwica • tytan', (.145, .165, .185))
GRAFIT = w.nowy_kolor('Kotwica • grafit', (.045, .055, .066))
CZERN = w.nowy_kolor('Kotwica • szczelina', (.012, .016, .021))
MIEDZ = w.nowy_kolor('Kotwica • miedź', (.70, .245, .100), .17)
MIEDZ_C = w.nowy_kolor('Kotwica • miedź w cieniu', (.46, .165, .070), .17)
MOSIADZ = w.nowy_kolor('Kotwica • mosiądz', (.80, .56, .24), .17)
CERAMIKA = w.nowy_kolor('Kotwica • izolator', (.80, .79, .76))
PRAD = w.nowy_kolor('Kotwica • pole', (.055, .40, .52), 1.0)
PRAD_C = w.nowy_kolor('Kotwica • pole ciche', (.018, .175, .24), 1.0)
BIALE = w.nowy_kolor('Kotwica • biel lamp', (.98, .93, .84), .85)
BURSZTYN = w.nowy_kolor('Kotwica • bursztyn', (1.0, .40, .05), .81)
PALETA = dict(jasny=BIEL_C, sredni=TYTAN, spod=GRAFIT, ciemny=CZERN, swiatlo=PRAD, zlacze=MIEDZ, cios=(124, 88))


# ── Drobne części ──
def oslony(L, u0, u1, v0, v1, du, dv, los, m=(None,), okna=.25, gr=7.0):
    """Pancerz z osobnych płyt różnej grubości; część pól to okna załogi, kraty albo włazy."""
    n, k = max(1, round((u1 - u0) / du)), max(1, round((v1 - v0) / dv)); a, b = (u1 - u0) / n, (v1 - v0) / k; L.plyta([(u0, v0), (u1, v0), (u1, v1), (u0, v1)], .5, CZERN)
    for i in range(n):
        for j in range(k):
            p, q, r, s = u0 + i * a + 1.6, u0 + (i + 1) * a - 1.6, v0 + j * b + 1.6, v0 + (j + 1) * b - 1.6; t = los.random(); barwa = (BIEL, BIEL, BIEL_C, BIEL, POPIEL)[int(los.integers(5))]
            if t < okna: L.kostka(p, q, r, s, .5, gr * .5, TYTAN, 2); L.okna(p + 5, q - 5, r + (s - r) * .22, r + (s - r) * .22 + max(3.5, 3.5 * round((s - r) * .55 / 3.5)), gr * .5 + .5)
            elif t < okna + .10: L.kostka(p, q, r, s, .5, gr * .6, TYTAN, 2); L.plyta([(p + 4, r + 4), (q - 4, r + 4), (q - 4, s - 4), (p + 4, s - 4)], gr * .6 + .5, w.vent)
            else:
                g = gr * los.uniform(.75, 1.25); L.kostka(p, q, r, s, .5, g, barwa, 3)
                if t > .82: c, d = (p + q) / 2, (r + s) / 2; L.kostka(c - 6, c + 6, d - 5, d + 5, g, g + 3, POPIEL, 1.2)


def izolator(p, h, r, m_gora=MIEDZ):
    """Kolumna z kloszami, na wierzchu miedziana głowica."""
    n = max(4, int(h / (r * .62))); pr = [(0, r * .8, GRAFIT), (r * .4, r * .8, GRAFIT), (r * .4, r * .55, CERAMIKA)]
    for i in range(n): z = r * .4 + (h - r * .8) * (i + .5) / n; d = (h - r * .8) / n; pr += [(z - d * .30, r * .52, CERAMIKA), (z - d * .05, r, CERAMIKA), (z + d * .12, r * .55, CERAMIKA)]
    R.toczenie(p, (0, 0, 1), pr + [(h - r * .3, r * .55, m_gora), (h, r * .7, m_gora), (h + r * .5, r * .7, m_gora), (h + r * .9, r * .3, m_gora), (h + r * .9, 0, m_gora)], CERAMIKA, 14, 30)


def zwoj(p, z, r, m):
    """Zwój miedzianej rury wokół kolumny o rzucie p (x, y)."""
    P = np.concatenate([p, np.full((len(p), 1), float(z))], 1); t = np.roll(P, -1, 0) - np.roll(P, 1, 0); t /= np.linalg.norm(t, axis=1, keepdims=True); n = np.stack([t[:, 1], -t[:, 0], t[:, 2] * 0], 1); a = 2 * math.pi * (np.arange(6) + .5) / 6
    R.siec(np.stack([P + n * r * math.cos(q) + V3(0, 0, r * math.sin(q)) for q in a], 1), K(m), zu=True, zv=True, kat=70, odwroc=False)


def rzut_zaokr(x0, x1, y0, y1, r, n=4):
    P = []
    for cx, cy, f in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)): P += [(cx + r * math.cos(math.radians(f + 90 * i / n)), cy + r * math.sin(math.radians(f + 90 * i / n))) for i in range(n + 1)]
    return np.array(P)


# ── Blok: kolumna rdzenia z uzwojeniem ──
UZW = (300.0, 940.0)                                 # zakres uzwojenia na bloku


def blok():
    los = np.random.default_rng(12); zs = np.linspace(-300, 1380, 13); P = np.array([np.concatenate([B.plan(*przekroj(z), SC), np.full((8, 1), z)], 1) for z in zs]); R.siec(P, lambda i, j: K(TYTAN if j % 2 == 0 else GRAFIT), zv=True, kat=24, odwroc=True)
    # dół i głowa w osłonach: siatka płyt idzie po ścianie, więc każde pole ma własne lico
    ile = (5, 7, 5, 7)
    for nr, n in enumerate(ile):
        for i in range(n):
            for z0, z1 in ((-290, -110), (-110, 80), (80, 270), (970, 1100), (1100, 1230), (1230, 1370)):
                if nr == 1 and z0 < 80 or nr == 3 and z0 < -200: continue
                a, u, no = sciana(nr, (i + .02) / n, (z0 + z1) / 2); b, _, _ = sciana(nr, (i + .98) / n, (z0 + z1) / 2); g, _, _ = sciana(nr, .5, z1 - 3); d, _, _ = sciana(nr, .5, z0 + 3); v = g - d; v = v - (v @ u) * u; L = B.Lico((a + b) / 2, u, v / np.linalg.norm(v), no); sz, h = np.linalg.norm(b - a) / 2, np.linalg.norm(v) / 2; t = los.random()
                if t < .30: oslony(L, -sz, sz, -h, h, sz, h, los, okna=.55)
                elif t < .42: L.kostka(-sz, sz, -h, h, 0, 9, TYTAN, 5); [L.kostka(-sz + min(8, sz * .4), sz - min(8, sz * .4), q - 2.4, q + 2.4, 9, 13, POPIEL, 1) for q in np.linspace(-h + 14, h - 14, 9)]
                else: L.kostka(-sz, sz, -h, h, 0, 11, BIEL if t < .8 else BIEL_C, 6); L.kostka(-sz + min(14, sz * .4), sz - min(14, sz * .4), -h * .62, -h * .62 + 3.4, 11, 12, PRAD_C if t < .55 else POPIEL); L.pole(-sz + min(16, sz * .45), sz - min(16, sz * .45), h * .05, h * .05 + 17.5, 5, 4, None, POPIEL, 30, None, 16)
    # uzwojenie między dwiema tarczami; w szczelinach zwojów świeci pole
    for z in (UZW[0] - 14, UZW[1] - 6):
        p = B.odsun(B.plan(*przekroj(z), SC), -42); B.trzon(p, z, p, z + 22, POPIEL, None, POPIEL); B.czapka(np.concatenate([p, np.full((len(p), 1), z)], 1), POPIEL, V3(0, 0, -1)); B.gzyms(p, z + 4, 14, 8, BIEL_C, MIEDZ)
    n = 17
    for i in range(n):
        z = UZW[0] + 26 + (UZW[1] - UZW[0] - 50) * (i + .5) / n; q = przekroj(z); zwoj(rzut_zaokr(q[0] - 20, q[1] + 20, q[2] - 20, q[3] + 16, 66), z, 14.5, MIEDZ if i % 5 else MIEDZ_C)
        if i: z -= (UZW[1] - UZW[0] - 50) / n / 2; q = przekroj(z); p = rzut_zaokr(q[0] - 9, q[1] + 9, q[2] - 9, q[3] + 7, 60); R.siec(np.stack([np.concatenate([p, np.full((len(p), 1), z - 3.5)], 1), np.concatenate([p, np.full((len(p), 1), z + 3.5)], 1)], 1), K(PRAD), zu=True, kat=60)
    zk = np.linspace(UZW[0], UZW[1] + 6, 6)
    for nr, n in enumerate((3, 4, 3, 4)):                                    # klamry przez całe uzwojenie
        for i in range(n + 1): zebro(nr, i / n, zk, 22, lambda z: 46, GRAFIT, 0, None, CZERN)
    for nr, n in enumerate(ile):                                             # żebra głowy i dołu: ciężkie, z miedzianą listwą
        for i in (0, n): zebro(nr, i / n, np.linspace(-300, UZW[0] - 14, 5), 30, lambda z: 32 + 20 * float(np.clip((40 - z) / 340, 0, 1)), BIEL_C, 0, MIEDZ, POPIEL); zebro(nr, i / n, np.linspace(UZW[1] + 14, 1380, 4), 30, lambda z: 32, BIEL_C, 70, MIEDZ, POPIEL, POPIEL)
    # szczyt: pomost, trzy izolatory i miedziane mosty prądowe; prąd z cięciwy schodzi tędy do uzwojenia
    p = B.plan(*przekroj(1380), SC); z = 1380.0; B.czapka(np.concatenate([p, np.full((8, 1), z)], 1), GRAFIT, V3(0, 0, 1)); B.gzyms(B.odsun(p, 4), z - 12, 14, 12, BIEL_C, MIEDZ, PRAD); B.porecz(B.odsun(p, 3), z + 2, 1.4, 9)
    glo = []
    for x, y, h, r in ((-300, 2520, 150, 30), (-300, 2650, 190, 34), (-300, 2780, 230, 38)): R.pudlo(x, y, z, r * 2.8, r * 2.8, 22, POPIEL, 5); izolator((x, y, z + 22), h, r); glo.append(V3(x, y, z + 22 + h + r * .55))
    for i, g in enumerate(glo): R.rura(R.krzywa([g, g + V3(-60, 0, 34), g + V3(-128, 0, 0), (-440, g[1], z + 40), (-452, g[1], z - 14)], 12), 8, MIEDZ, 8)
    for x, y, a, h in ((-420, 2470, 70, 60), (-400, 2600, 40, 34)): R.pudlo(x, y, z, a, a, h, BIEL_C, 6); R.pudlo(x, y, z + h, a * .7, a * .7, 6, w.vent, 1)
    for x, y, h in ((-446, 2850, 110), (-262, 2424, 60)): KT.swiatlo_pozycyjne((x, y, z), h)
    return glo[-1]


# ── Podstawa ──
def podstawa():
    los = np.random.default_rng(5); ob = KT.obrys_podstawy(); B.bryla_x(ob, XA, XZ, TYTAN, GRAFIT)
    for x, k in ((XA, -1), (XZ, 1)):
        L = B.czolo(x, k); d = KT.spod(); L.pas(d, [(3, 0, POPIEL), (3, 14, POPIEL), (30, 14, MIEDZ), (34, 14, GRAFIT), (34, 0, GRAFIT)], False)
        KT.opaska_gory(L, [(6, 0, GRAFIT), (6, 9, GRAFIT), (9, 9, PRAD), (13, 9, BIEL_C), (34, 9, POPIEL), (34, 0, POPIEL)])
        for i in range(8):                                                   # ciężkie wręgi i pola osłon między nimi
            a = 1290 + i * 196; b = a + 176; z0 = float(np.interp(a, d[:, 0], d[:, 1])) + 58; zs = -650 if a < 1500 else -480 if a < 1980 else -340
            if b > 2880: break
            L.kostka(b, b + 20, float(np.interp(b + 10, d[:, 0], d[:, 1])) + 34, zs + 24, 0, 26, POPIEL, 5); oslony(L, a, b, z0, zs, 88, (zs - z0) / 4, los, okna=.3)
        for y in (640, 780, 920): L.kostka(y - 8, y + 8, float(np.interp(y, d[:, 0], d[:, 1])) + 34, -816, 0, 20, POPIEL, 4)
        for a, b in ((652, 768), (792, 908), (932, 1230)): L.pole(a, b, -912, -884, 7, 5, None, POPIEL, 38)
        for y, r in ((1120, 30), (1050, 20), (1190, 20)): L.krazek(y, -1010 if y == 1120 else -1000, [(0, 0, CZERN), (r + 9, 0, MIEDZ), (r + 9, 10, MIEDZ), (r, 12, GRAFIT), (r - 3, 3, CZERN), (0, 3, CZERN)], 18)
    L = B.bok(Y_KOS, 1); los = np.random.default_rng(23)                    # lico od kosmosu: osłony, dwa ciągi rur i skrzynie chłodnic
    oslony(L, XA + 14, XZ - 14, -1040, -700, 91, 85, los, okna=.25, gr=6); oslony(L, XA + 14, XZ - 14, -520, -330, 91, 95, los, okna=.35, gr=6)
    for u in np.linspace(XA + 8, XZ - 8, 6): L.kostka(u - 8, u + 8, -1050, -306, 0, 10, POPIEL, 3)
    L.kostka(XA, XZ, -700, -520, 0, 1, CZERN); [R.rura([(XA + 4, Y_KOS + 1.5, z), (XZ - 4, Y_KOS + 1.5, z)], 9, MIEDZ if i % 3 else BIEL_C, 8, (False, False)) for i, z in enumerate(range(-684, -530, 24))]
    L.kostka(XA, XZ, -318, -304, 0, 9, BIEL_C, 3); L.kostka(XA, XZ, -323, -318, 0, 7, PRAD)
    dziedziniec()
    L = B.Lico((0, 0, -769.4), (1, 0, 0), (0, 1, 0))                         # pokład między pasami: kratownice, przewody, linie ostrzegawcze
    for a, b in ((XA + 20, XF - GR_F - 20), (XF + GR_F + 20, XZ - 20)):
        L.kostka(a, b, 700, 770, -10, 3, w.vent, 1); L.kostka(a, b, 896, 1010, -10, 6, POPIEL, 3); [L.kostka(u, u + 6, 902, 1004, 6, 9, w.signal) for u in np.arange(a + 6, b - 8, 26)]
    for y in (800, 830, 860): R.rura([(XA + 4, y, -755), (XZ - 4, y, -755)], 9, MIEDZ if y == 830 else BIEL_C, 8)


def dziedziniec():
    """Pole rozdzielcze między blokiem a pasem fabrycznym: szyny zbiorcze wychodzą z budowli i idą dalej wzdłuż toru."""
    z = -330.0; B.bryla_x(np.array([(Y_TOR, -1010), (Y_KOS, -1010), (Y_KOS, z), (Y_TOR, z)], float), -946, XA, TYTAN, [GRAFIT, POPIEL, GRAFIT, POPIEL], przod=False); KT.lico_styku([(Y_TOR, -1010), (Y_KOS, -1010), (Y_KOS, z), (Y_TOR, z)], PALETA, [np.array([(a, -960), (a + 126, -960), (a + 126, -430), (a + 96, -400), (a + 30, -400), (a, -430)], float) for a in (2040, 2202, 2364, 2526, 2688)]); los = np.random.default_rng(17)
    for y, k in ((Y_TOR, -1), (Y_KOS, 1)): L = B.bok(y, k); L.kostka(-946, XA, z - 14, z + 1, 0, 10, BIEL_C, 3); L.kostka(-946, XA, z - 17, z - 14, 0, 8, PRAD); oslony(L, -940, XA - 6, -990, z - 30, 98, 158, los, okna=.3)
    B.porecz([(-944, Y_TOR - 6), (XA, Y_TOR - 6)], z + 1, 1.4, 9, None, False)
    for y in (2080, 2134, 2188):                                             # trzy szyny prądowe na izolatorach
        for x in (-900, -790, -690): izolator((x, y, z), 34, 11, MOSIADZ)
        R.rura([(-946, y, z + 50), (XA + 6, y, z + 50)], 13, MIEDZ, 8, (False, False))
    for x in (-880, -760): R.toczenie((x, 2300, z), (0, 0, 1), [(0, 46, POPIEL), (10, 46, BIEL), (74, 46, BIEL), (92, 34, BIEL_C), (100, 10, MOSIADZ), (112, 8, MOSIADZ), (112, 0, MOSIADZ)], BIEL, 20, 30)
    for x in np.arange(-920, -650, 54): R.pudlo(x, 2440, z, 40, 90, 46, BIEL_C if int(x) % 3 else POPIEL, 5); R.pudlo(x, 2440, z + 46, 26, 70, 4, w.vent, 1)
    for i, y in enumerate((2560, 2640, 2720, 2800)): R.rura([(-940, y, z + 26), (XA + 4, y, z + 26)], 22, BIEL_C if i % 2 else BIEL, 12, (True, True)); [R.toczenie((x, y, z + 26), (1, 0, 0), [(-5, 23, MOSIADZ), (-5, 26, MOSIADZ), (5, 26, MOSIADZ), (5, 23, MOSIADZ)], MOSIADZ, 12) for x in (-880, -780, -690)]
    for x, y in ((-900, 2034), (-720, 2034)): szyny.wozek(x, y, z + 1, 14, w.signal)


# ── Brama techniczna ──
Z_J0, Z_J1 = 690.0, 1010.0                           # jarzmo nad pasem zewnętrznym
Y_F0, Y_F1 = 1018.0, 1230.0


def filar():
    """Kolumna rdzenia między pasami: cokół w osłonach, uzwojenie, głowica."""
    los = np.random.default_rng(9); x0, x1 = XF - GR_F, XF + GR_F; p = B.plan(x0, x1, Y_F0, Y_F1, 26); B.trzon(p, -790, p, -260, TYTAN, lambda L, u0, u1, h, nr: oslony(L, u0, u1, 12, h - 8, (u1 - u0) / 2, 104, los, okna=.35, gr=5) if nr % 2 == 0 else L.kostka(-5, 5, 10, h - 10, 0, 4, MIEDZ, 1))
    r = B.plan(x0 + 34, x1 - 34, Y_F0 + 34, Y_F1 - 34, 14); B.trzon(r, -260, r, Z_J0 - 20, GRAFIT)
    for z in (-262, 210, Z_J0 - 34): B.trzon(p, z, p, z + 18, POPIEL, None, POPIEL); B.czapka(np.concatenate([p, np.full((8, 1), z)], 1), POPIEL, V3(0, 0, -1)); B.gzyms(B.odsun(p, 4), z + 3, 11, 4, BIEL_C, MIEDZ)
    for a, b, n in ((-244, 210, 13), (228, Z_J0 - 34, 12)):
        for i in range(n):
            z = a + (b - a) * (i + .5) / n; zwoj(rzut_zaokr(x0 + 22, x1 - 22, Y_F0 + 20, Y_F1 - 20, 44), z, 13.5, MIEDZ if i % 5 else MIEDZ_C)
            if i: q = rzut_zaokr(x0 + 32, x1 - 32, Y_F0 + 30, Y_F1 - 30, 38); h = z - (b - a) / n / 2; R.siec(np.stack([np.concatenate([q, np.full((len(q), 1), h - 3)], 1), np.concatenate([q, np.full((len(q), 1), h + 3)], 1)], 1), K(PRAD), zu=True, kat=60)
    for x in (x0 + 60, XF, x1 - 60):                                         # klamry przez uzwojenie
        for y, k in ((Y_F0 + 5, -1), (Y_F1 - 5, 1)): L = B.bok(y, k); L.kostka(x - 9, x + 9, -250, Z_J0 - 30, -10, 0, GRAFIT, 3, True)


def jarzmo():
    """Rdzeń z pięciu pakietów blach spina filar z blokiem; w szczelinach między pakietami świeci pole. Pod spodem ścięte naroża."""
    G = ((-178, -118), (-104, -40), (-26, 26), (40, 104), (118, 178)); y1 = 2262.0
    for i, (a, b) in enumerate(G):
        d = (30, 12, 0, 12, 30)[i]; ob = np.array([(Y_F0 + d * .5, Z_J0 + 60), (Y_F0 + 40 + d * .5, Z_J0 - 20), (Y_F1 + 14, Z_J0 - 20), (Y_F1 + 150, Z_J0 + 70 + d), (1960, Z_J0 + 70 + d), (2090, Z_J0 - 40), (y1, Z_J0 - 40), (y1, Z_J1 - d), (Y_F0 + 190, Z_J1 - d), (Y_F0 + d * .5, Z_J1 - 130 - d)], float); B.bryla_x(ob, XF + a, XF + b, BIEL_C if i % 2 == 0 else POPIEL, [POPIEL, POPIEL, POPIEL, POPIEL, POPIEL, POPIEL, GRAFIT, BIEL, BIEL, BIEL_C])
        if i < 4: c = G[i + 1][0]; ob2 = B.odsun(ob, 16); B.bryla_x(ob2, XF + b, XF + c, CZERN, CZERN); L = B.czolo(0, 1); L.oscieze(B.odsun(ob, 13), XF + (b + c) / 2 - 2.5, XF + (b + c) / 2 + 2.5, PRAD, do_srodka=False)
    for x, k in ((XF - 178, -1), (XF + 178, 1)):                             # lica: osłony, miedziana listwa, okna sterowni, światła przejazdu
        L = B.czolo(x, k); los = np.random.default_rng(31); oslony(L, 1420, 2060, 800, 956, 80, 78, los, okna=.30, gr=8)
        L.kostka(1260, 2200, 774, 780, 0, 7, MIEDZ, 1.5, True); L.kostka(1260, 2200, 964, 970, 0, 7, MIEDZ, 1.5)
        for i in range(15): y = 1400 + i * 40; L.kostka(y - 7, y + 7, 742, 756, -30, -12, BURSZTYN, 0, True)
        for y in (1300, 1330, 1360): L.kostka(y - 10, y + 10, 700 + (y - 1230) * .6, 990 - max(0, 1208 - y), 0, 10, POPIEL, 3)
    for x in (XF - 110, XF, XF + 110):                                       # ściągi poprzeczne na wierzchu
        R.pudlo(x, 1700, Z_J1 - 14, 40, 460, 20, GRAFIT, 5)
    for y in (1330, 1500, 1900, 2060): R.pudlo(XF, y, Z_J1 - 30, 372, 26, 42, POPIEL, 6)
    for y in (1600, 1700, 1800): izolator((XF, y, Z_J1 + 6), 96, 24)
    R.rura(R.krzywa([(XF, 1600, Z_J1 + 114), (XF, 1650, Z_J1 + 128), (XF, 1700, Z_J1 + 114), (XF, 1750, Z_J1 + 128), (XF, 1800, Z_J1 + 114), (XF, 2010, Z_J1 + 150), (XF, 2330, Z_J1 + 90)], 26), 8, MIEDZ, 8)


def ramie():
    """Ramię z sygnałami nad pasem głównym: kratownica wspornikowa zwężona ku końcowi, pomost, lampy i nakładki ostrzegawcze."""
    y0, y1 = Y_F0 + 60, -190.0; n = 9; d = lambda y: (y - y1) / (y0 - y1); dol = lambda y: 782 - 12 * d(y); gora = lambda y: 812 + 150 * d(y) ** 1.1; hx = lambda y: 34 + 74 * d(y); Y = [y0 + (y1 - y0) * i / n for i in range(n + 1)]; x = XF
    for s in (-1, 1):
        R.rura([(x + s * hx(y), y, dol(y)) for y in Y], 11, BIEL_C, 6); R.rura([(x + s * hx(y) * .55, y, gora(y)) for y in Y], 9, BIEL, 6)
        for i, (a, b) in enumerate(zip(Y, Y[1:])): R.rura([(x + s * hx(a), a, dol(a)), (x + s * hx(b) * .55, b, gora(b))] if i % 2 else [(x + s * hx(a) * .55, a, gora(a)), (x + s * hx(b), b, dol(b))], 6, POPIEL, 5, (False, False)); R.rura([(x + s * hx(b), b, dol(b)), (x + s * hx(b) * .55, b, gora(b))], 5, POPIEL, 5, (False, False))
        for i in range(n * 2): y = y0 + (y1 - y0) * (i + .5) / n / 2; R.pudlo(x + s * (hx(y) + 8), y, dol(y) - 13, 9, 26, 9, BURSZTYN if i % 6 == 5 else BIALE, 0)
    for a, b in zip(Y, Y[1:]): R.rura([(x - hx(b), b, dol(b)), (x + hx(b), b, dol(b))], 6, POPIEL, 5, (False, False)); R.rura([(x - hx(a), a, dol(a)), (x + hx(b), b, dol(b))], 4, POPIEL, 4, (False, False))
    P = [(x + s * 11, y, dol(y) + 10) for s in (-1, 1) for y in (y0, y1)]; R.dodaj([P[0], P[1], P[3], P[2]], [(0, 1, 2, 3)], K(w.vent)); R.dodaj([P[0], P[2], P[3], P[1]], [(0, 1, 2, 3)], K(w.vent))
    R.pudlo(x, y1 - 14, 772, 96, 34, 56, w.signal, 6); R.pudlo(x, y1 - 32, 780, 70, 6, 40, GRAFIT, 2); KT.swiatlo_pozycyjne((x, y1 - 10, 828), 40)
    for y in (720, 250): R.pudlo(x, y, dol(y) - 24, 74, 58, 26, BIEL_C, 6); R.pudlo(x, y, dol(y) - 30, 50, 40, 8, BIALE, 0)      # wózki suwnicy z lampami
    for zn in (-1, 1): R.rura([(x + zn * 40, Y_F0 + 60, Z_J1 - 90), (x + zn * 30, 420, gora(420) + 6)], 5, SAT, 5, (False, False)); R.rura([(x + zn * 46, Y_F0 + 90, Z_J1 - 40), (x + zn * 20, 60, gora(60) + 6)], 5, SAT, 5, (False, False))


def napisy(s):
    for k in (-1, 1):
        L = B.czolo(s * XF + k * 179, k); L.kostka(1112, 1282, 760, 888, 0, 12, GRAFIT, 5); L.godlo(1197, 824, 72, w.enamel, MOSIADZ, .7, 12)
        L.kostka(1560, 1916, 832, 926, 6, 16, GRAFIT, 4); M = B.Lico(L.o + L.w * 16, L.u, L.v, L.w); M.napis('TN 21', 1738, 879, 58, w.enamel, 4)
    x = s * XA; k = -s; L = B.czolo(x + k * 34, k); L.kostka(2130, 2690, 92, 236, -70, 0, GRAFIT, 8); q = np.array([(2146, 108), (2674, 108), (2674, 220), (2146, 220)]); L.pas(q, [(-6, 0, MIEDZ), (-6, 4, MIEDZ), (0, 4, CZERN), (0, .4, CZERN)]); L.napis('ENERGIA 21', 2410, 164, 46, w.enamel, 4)


def kotwica(s, nazwa):
    n = [0]
    def licz(co): t = R.trojkaty(); print(f'    {co}: {t - n[0]}', end='', flush=True); n[0] = t
    S.wspornik(); podstawa(); licz('podstawa'); g = blok(); licz('blok'); KT.but(PALETA); licz('stopa'); filar(); licz('filar'); jarzmo(); licz('jarzmo'); ramie(); licz('ramię')
    G, gn = KT.glowica(PALETA); KT.sploty(s, G, gn, MIEDZ); KT.maszt(s, -210, BIEL_C, POPIEL); KT.siodlo(s, BIEL)
    zs = KT.z_siodla(s); R.rura(R.krzywa([(KT.X_SIODLA - 70, S.CZUBEK[1], zs), (300, 2784, zs + 60), (60, 2782, 1420), (-160, 2780, 1600), g], 20), 6.5, NITKA, 6)      # rdzeń nadprzewodnika z cięciwy do izolatora
    KT.harfa([sciana(0, 1.0, z)[0] + sciana(0, 1.0, z)[2] * 30 for z in np.linspace(120, 1200, 11)], np.linspace(40, 900, 11)); licz('liny'); print()
    if s < 0: B.lustro_x()
    KT.ciecz(s); napisy(s)
    return R.czesc(nazwa, 'wyroznione')
