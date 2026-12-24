# KOTWICA KU MIASTU (przęsła 239 i 746): kamień i porcelana. Brama jest znakiem Terra Novy w skali budowli: na smukłym filarze między
# pasami stoi pierścień ze słońcem, a z niego rozkładają się skrzydła z trzech lotek — jedno nad pasem głównym, drugie w blok kotwiący.
# Blok to wieża z tarasami i ogrodami, w jej licu od Struny siedzi głowica, w której kończą się sploty cięciwy.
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
import zielen as Z
from struna_kotwica import XA, XZ, XF, GR_F, Y_KOS, Y_TOR, SC, GZYMSY, przekroj, sciana, zebro, szyb

MARMUR = w.nowy_kolor('Kotwica • marmur', (.645, .585, .485))
KAMIEN = w.nowy_kolor('Kotwica • kamień', (.445, .405, .338))
TRAWERTYN = w.nowy_kolor('Kotwica • trawertyn', (.305, .275, .228))
LUPEK = w.nowy_kolor('Kotwica • łupek', (.092, .106, .124), .06)
ZAR = w.nowy_kolor('Kotwica • ciepła linia', (.95, .50, .17), .81)
ZAR_C = w.nowy_kolor('Kotwica • ciepła linia cicha', (.42, .205, .062), .81)
SLONCE = w.nowy_kolor('Kotwica • słońce', (1.0, .60, .22), .89)
ZLOTO = w.nowy_kolor('Kotwica • złoto', (.86, .55, .19), .17)
TRAWA = w.nowy_kolor('Kotwica • trawa', (.085, .165, .045))
WODA = w.nowy_kolor('Kotwica • woda', (.012, .085, .11))

PALETA = dict(jasny=MARMUR, sredni=KAMIEN, spod=TRAWERTYN, ciemny=LUPEK, swiatlo=ZAR, zlacze=MOS)

SK = 14.0                                            # skala znaku: jednostka rysunku → metry
YC, ZC = 1124.0, 1086.0                              # środek pierścienia


# ── Blok kotwiący ──
# Jeden monolit: od strony toru odchyla się łukiem jak płetwy Struny, od miasta cofa się tarasami. Trzymają go kamienne żebra na pełną
# wysokość, wyższe od korony; okna siedzą głęboko między nimi, a na wysokości trzech gzymsów wiszą ogrody.
def blok():
    los = np.random.default_rng(21); zs = np.linspace(-300, 1380, 15)
    P = np.array([np.concatenate([B.plan(*przekroj(z), SC), np.full((8, 1), z)], 1) for z in zs]); ton = 1 + .05 * (los.random((16, 8)) - .5)
    R.siec(P, lambda i, j: K(KAMIEN if j % 2 == 0 else TRAWERTYN, ton[i, j]), zv=True, kat=24, odwroc=True)
    ile = (4, 6, 4, 6); wys = {0: (90, 60, 60, 90, 150), 1: (150, 110, 70, 70, 100, 130, 170), 2: (170, 120, 120, 120, 130), 3: (130, 90, 60, 60, 60, 70, 90)}
    gl = lambda z: 30 + 14 * float(np.clip((60 - z) / 360, 0, 1))
    for nr, n in enumerate(ile):
        for i in range(n + 1): zebro(nr, i / n, zs, 26 if i in (0, n) else 20, gl, MARMUR, wys[nr][i], ZAR if i in (0, n) else None, KAMIEN, MOS)
        for i in range(n):
            a, b = (i + .15) / n, (i + .85) / n; pelne = (i + nr) % 3 == 2
            for z0, z1 in (((110, 502), (540, 912)) if pelne else ((-262, 72), (110, 502), (540, 912), (950, 1330))):
                if nr == 1 and z0 < 300 or nr == 3 and z0 < 0: continue        # tu stoi głowica i stopa, z tyłu dziedziniec
                szyb(nr, a, b, z0 + 8, z0 + 8 + 24.5 * int((z1 - z0 - 10) // 24.5), MARMUR)
        for j, z in enumerate(GZYMSY):                                       # wiszące ogrody: płyta między żebrami, balustrada, żywopłot i drzewa
            for i in range(n):
                (p, u, no), (q, _, _) = sciana(nr, (i + .1) / n, z), sciana(nr, (i + .9) / n, z); no = V3(no[0], no[1], 0); no /= np.linalg.norm(no); g = 24.0; e = [p, p + no * g, p + no * (g + 2), p + no * (g + 2), p + no * g, p + no * g, p]; h = (-9, -6, -4, 3.2, 3.2, 0, 0)
                R.siec(np.array([[r + V3(0, 0, k) for r, k in zip(e, h)], [r + q - p + V3(0, 0, k) for r, k in zip(e, h)]]), lambda _, k: K((ZAR, MARMUR, MARMUR, MOS, MARMUR, LUPEK)[k]), kat=20)
                R.siec(np.array([[r + f for r in (p + no * (g - 8), p + no * (g - 7) + V3(0, 0, 3.4), p + no * (g - 2), p + no * g)] for f in (V3(0, 0, 0), q - p)]), K(w.foliage), kat=60, odwroc=True)
                B.drzewa([(p + no * 9)[:2], (q + no * 9)[:2]], z, 5, 8.0, los, mix='dach'); Z.zwisy([(p + no * (g + 3.4))[:2], (q + no * (g + 3.4))[:2]], z + 3.6, (7, 16), 13)
    # szczyt: cofnięta korona ze szklanym pasem i dachem, nad grzbietem od kosmosu ostrze z nitką światła, jak czubki płetw
    p = B.plan(*przekroj(1380), SC); q = B.odsun(p, 26); B.czapka(np.concatenate([p, np.full((8, 1), 1379.0)], 1), LUPEK, V3(0, 0, 1)); B.trzon(q, 1379, q, 1414, w.glazing); B.czapka(np.concatenate([q, np.full((8, 1), 1413.0)], 1), KAMIEN, V3(0, 0, -1)); B.gzyms(q, 1410, 10, 9, MARMUR, MOS, ZAR); B.trzon(B.odsun(q, -6), 1418, B.odsun(q, 60), 1446, KAMIEN, None, KAMIEN)
    C = np.array([(-357, 2700, 1330), (-357, 2740, 1470), (-357, 2772, 1600), (-357, 2790, 1720)], float); C = R.krzywa(C, 12); k = np.linspace(0, 1, 13); ci, gr = R.wart((0, .5, 1), (190, 110, 14), k), R.wart((0, .5, 1), (70, 44, 6), k)
    S.ostrze(C, ci, gr, (.02, 1.1), None, KAMIEN, wierzch=PORC); KT.swiatlo_pozycyjne(C[-1] + V3(0, 0, -4), 36, LAMPKA)


# ── Podstawa ──
def podstawa():
    ob = KT.obrys_podstawy(); B.bryla_x(ob, XA, XZ, KAMIEN, TRAWERTYN)
    for x, k in ((XA, -1), (XZ, 1)):                                         # lico, przez które przechodzą klingi: opaska wzdłuż spodu, ślepa arkada, okna, wstęga pod klingami
        L = B.czolo(x, k); d = KT.spod(); L.pas(d, [(3, 0, MARMUR), (3, 11, MARMUR), (26, 11, MOS), (29, 11, GRA), (29, 0, GRA)], False)
        KT.opaska_gory(L, [(6, 0, GRA), (6, 9, GRA), (9, 9, ZAR), (13, 9, MARMUR), (30, 9, MARMUR), (30, 0, MARMUR)])
        for i in range(9):
            a = 1300 + i * 172; b = a + 128; z0 = float(np.interp((a + b) / 2, d[:, 0], d[:, 1])) + 70; zs = -720 if i < 1 else -640 if a < 1960 else -520
            if zs - z0 < 60: continue
            q = B.brama_obrys(a, b, z0, zs, 52, 12); L.pas(q, [(-13, 0, MARMUR), (-13, 9, MARMUR), (0, 9, MARMUR), (0, 1, MARMUR)]); L.plyta(q, 1.0, TRAWERTYN); L.okna(a + 14, b - 14, z0 + 10, zs, 1.8)
            for v in np.arange(z0 + 10 + 24.5, zs - 6, 24.5): L.kostka(a, b, v - 1.4, v + 1.4, 1.8, 5, MARMUR, .6)
            L.kostka((a + b) / 2 - 3, (a + b) / 2 + 3, z0, zs + 20, 1.8, 6, MARMUR, 1)
        for a, b in ((560, 900), (940, 1240)): L.pole(a, b, -900, -865 + 7, 6, 5, None, MARMUR, 34)
    # lico od kosmosu: pięć wysokich nisz między filarami, w środkowej znak, pod koroną muru linia światła
    L = B.bok(Y_KOS, 1); n = 5; d = (XZ - XA) / n
    for i in range(n + 1): u = XA + i * d; L.kostka(max(XA, u - 13), min(XZ, u + 13), -1050, -318, 0, 9, MARMUR, 3)
    for i in range(n):
        a, b = XA + i * d + 22, XA + (i + 1) * d - 22; q = B.brama_obrys(a, b, -1010, -420, 44, 12); L.pas(q, [(-8, 0, MARMUR), (-8, 7, MARMUR), (0, 7, MARMUR), (0, 1, MARMUR)]); L.plyta(q, 1.0, TRAWERTYN)
        if i == 2: L.krazek((a + b) / 2, -520, [(33, 1, MOS), (33, 6, MOS), (30, 6, LUPEK), (0, 6, LUPEK)], 28); L.godlo((a + b) / 2, -520, 25, w.enamel, MOS, .7, 6)
        L.okna(a + 9, b - 9, -1000, -1000 + 24.5 * (17 if i == 2 else 23), 1.8); [L.kostka(a, b, v - 1.4, v + 1.4, 1.8, 5, MARMUR, .6) for v in np.arange(-975.5, -590 if i == 2 else -440, 24.5)]; L.kostka((a + b) / 2 - 2, (a + b) / 2 + 2, -1010, -590 if i == 2 else -430, 1.8, 6, MARMUR, .8)
    L.kostka(XA, XZ, -318, -304, 0, 9, MARMUR, 3); L.kostka(XA, XZ, -322, -318, 0, 7, ZAR)
    dziedziniec()
    # wierzch podstawy w szczelinie między pasami: posadzka z ciosów, droga obsługi, linie światła i zieleń u stóp filara
    L = B.Lico((0, 0, -769.4), (1, 0, 0), (0, 1, 0)); L.spoiny(XA + 6, XZ - 6, 680, 1016, 48, 48, .3, TRAWERTYN, 1.4)
    for x in (XA + 16, XZ - 16): L.kostka(x - 1.5, x + 1.5, 660, 1236, -14, 2.0, ZAR)
    for a, b in ((XA + 40, XF - GR_F - 26), (XF + GR_F + 26, XZ - 40)): L.kostka(a, b, 900, 1010, -8, 4, MARMUR, 2); L.plyta([(a + 6, 906), (b - 6, 906), (b - 6, 1004), (a + 6, 1004)], 4.6, TRAWA); B.drzewa([(a + 14, 930), (b - 14, 930)], -765, 4, 8, np.random.default_rng(3)); B.drzewa([(a + 14, 980), (b - 14, 980)], -765, 4, 8, np.random.default_rng(4))


def dziedziniec():
    """Plac między blokiem a sąsiednim otoczeniem: w licu od miasta wysoka arkada, na wierzchu ogród pod szkłem, basen i aleja."""
    los = np.random.default_rng(8); z = -330.0; B.bryla_x(np.array([(Y_TOR, -1010), (Y_KOS, -1010), (Y_KOS, z), (Y_TOR, z)], float), -946, XA, KAMIEN, [TRAWERTYN, KAMIEN, LUPEK, KAMIEN], przod=False)
    KT.lico_styku([(Y_TOR, -1010), (Y_KOS, -1010), (Y_KOS, z), (Y_TOR, z)], PALETA, [B.brama_obrys(2040 + i * 162, 2040 + i * 162 + 126, -960, -470, 60, 12) for i in range(5)])
    for y, k in ((Y_TOR, -1), (Y_KOS, 1)): L = B.bok(y, k); L.kostka(-946, XA, z - 12, z + 1, 0, 8, MARMUR, 3); L.kostka(-946, XA, z - 15, z - 12, 0, 6, ZAR); [L.pole(a, a + 60, -960, -400, 6, 5, None, MARMUR, 30, 24.5) for a in (-918, -824, -730)]
    B.porecz([(-944, Y_TOR - 5), (XA, Y_TOR - 5)], z + 1, 1.4, 9, None, False); P = B.Lico((0, 0, z), (1, 0, 0), (0, 1, 0))
    P.plyta([(-946, 2044), (XA, 2044), (XA, 2092), (-946, 2092)], .8, w.slab); P.spoiny(-940, XA - 4, 2100, 2600, 26, 26, .5, KAMIEN, .7)
    for a, b in ((2112, 2196), (2470, 2560)): P.kostka(-930, -660, a, b, 0, 3, MARMUR, 1); P.plyta([(-926, a + 4), (-664, a + 4), (-664, b - 4), (-926, b - 4)], 3.4, TRAWA); [B.drzewa([(-914, y), (-676, y)], z + 3, 9, 8.5, los) for y in (a + 20, b - 20)]
    P.kostka(-900, -700, 2250, 2420, 0, 4, MARMUR, 1.5); P.plyta([(-892, 2258), (-708, 2258), (-708, 2412), (-892, 2412)], 4.4, WODA); R.toczenie((-800, 2335, z), (0, 0, 1), [(0, 22, MARMUR), (18, 14, MOS), (26, 34, WODA), (28, 0, WODA)], MARMUR, 16)
    # ogród pod szkłem: przezroczyste tafle na żebrach, w środku drzewa i linia światła pod kalenicą
    y0, y1, h, x0, x1 = 2616.0, 2868.0, 96.0, -936.0, -664.0; ym, r = (y0 + y1) / 2, (y1 - y0) / 2; fi = np.linspace(math.pi, 0, 8); lk = [(ym + r * math.cos(f), z + 5 + h * math.sin(f)) for f in fi]; X = np.linspace(x0, x1, 6)
    P.kostka(x0 - 5, x1 + 5, y0 - 7, y1 + 7, 0, 5, MARMUR, 1.5); P.plyta([(x0 + 4, y0 + 8), (x1 - 4, y0 + 8), (x1 - 4, y1 - 8), (x0 + 4, y1 - 8)], 5.6, TRAWA)
    for a, b in zip(X, X[1:]):
        for (ya, za), (yb, zb) in zip(lk, lk[1:]): R.tafla([(a, ya, za), (b, ya, za), (b, yb, zb), (a, yb, zb)], w.szyba, (0, (ya + yb) / 2 - ym, (za + zb) / 2 - z))
    for x in X: R.rura([(x, *q) for q in lk], 3.0, MARMUR, 4, (False, False), 30)
    for q in lk[1:-1]: R.rura([(x0, *q), (x1, *q)], 1.6, MOS, 4, (False, False))
    for x in (x0, x1): R.tafla([(x, *lk[0]), (x, *lk[1]), (x, *lk[6]), (x, *lk[7])], w.szyba, (x + 800, 0, 0)); R.tafla([(x, *lk[1]), (x, *lk[2]), (x, *lk[5]), (x, *lk[6])], w.szyba, (x + 800, 0, 0)); R.tafla([(x, *lk[2]), (x, *lk[3]), (x, *lk[4]), (x, *lk[5])], w.szyba, (x + 800, 0, 0))
    R.pudlo((x0 + x1) / 2, ym, z + h - 6, x1 - x0 - 8, 5, 2, w.strip, 0)
    for y in (ym - 74, ym - 28, ym + 28, ym + 74): B.drzewa([(x0 + 14, y), (x1 - 14, y)], z + 5, 10, 11 if abs(y - ym) < 40 else 8, los, mix='palmiarnia')
    for x, y in ((-900, 2056), (-820, 2078), (-700, 2056)): szyny.wozek(x, y, z + 1, 13)


# ── Brama: filar, pierścień, skrzydła ──
def filar():
    y0, y1 = 1018.0, 1230.0; x0, x1 = XF - GR_F, XF + GR_F; pas_ = ((-790, -700, 0), (-700, -300, 10), (-300, 60, 16), (60, 420, 22), (420, 700, 28))
    for i, (z0, z1, d) in enumerate(pas_):
        p = B.plan(x0 + d, x1 - d, y0 + d * .5, y1 - d * .5, 20); B.trzon(p, z0, p, z1, MARMUR if i % 2 else KAMIEN, (lambda L, u0, u1, h, nr: _lico_filara(L, u0, u1, h, nr)) if i else None, KAMIEN)      # z półką: wyższy człon jest węższy
        B.gzyms(p, z1 - 9, 9, 7, MARMUR, MOS)
    # głowica pod pierścieniem
    for z0, z1, d0, d1 in ((700, 722, 26, 10), (722, 742, 10, 10)): B.trzon(B.plan(x0 + d0, x1 - d0, y0 + d0 * .5, y1 - d0 * .5, 20), z0, B.plan(x0 + d1, x1 - d1, y0 + d1 * .5, y1 - d1 * .5, 20), z1, MARMUR, None, MARMUR)


def _lico_filara(L, u0, u1, h, nr):
    if nr % 2: return L.kostka(-1.5, 1.5, 14, h - 14, 0, 2, ZAR_C)             # ścięte naroże: nitka światła
    s = (u1 - u0) / 2; q = s * .36
    for a, b in ((-s, -s + 13), (s - 13, s)): L.kostka(a, b, 0, h - 9, 0, 9, MARMUR, 3)
    for k in (-1, 1): L.kostka(*sorted((k * q, k * (q + 11))), 0, h - 9, 0, 11, MARMUR, 3); L.spoiny(*sorted((k * (q + 12), k * (s - 14))), 0, h - 10, 24, 10.5, .5, TRAWERTYN, .8)
    L.okna(-q, q, 12, h - 20, 1.0); [L.kostka(-q, q, v - 1.4, v + 1.4, 1, 5, MARMUR, .6) for v in np.arange(36.5, h - 24, 24.5)]


def lotka(i, zn):
    """Obrys lotki skrzydła w (y, z), jak w znaku: prosta od dołu, z końcem podciągniętym w górę; bieg przeciwny do zegara."""
    a, b, h = 20 * SK, (82 - 13 * i) * SK, ZC + (10 - 11 * i) * SK; q = np.array([(a, h), (b - 16 * SK, h), (b - 13 * SK, h + 1.1 * SK), (b, h + 12 * SK), (b - 10 * SK, h + 10.2 * SK), (a, h + 7.4 * SK)])
    if zn < 0: q = (q * (-1, 1))[::-1]
    return q + (YC, 0)


def skrzydla():
    G = (62.0, 52.0, 44.0)
    for zn in (-1, 1):
        for i in range(3):
            q = lotka(i, zn); g = G[i]; B.bryla_x(q, XF - g, XF + g, PORC, [KAMIEN] * 6)
            dol, gora = (q[1], q[0]) if zn < 0 else (q[0], q[1]); lew, pra = min(q[:, 0]), max(q[:, 0])
            for x, k in ((XF - g, -1), (XF + g, 1)):
                L = B.czolo(x, k); L.pas(B.odsun(q, 5), [(-5, 0, MOS), (-5, 4, MOS), (2, 4, MOS), (2, 0, MOS)])              # złota krawędź lotki
                h0 = ZC + (10 - 11 * i) * SK; a, b = YC + zn * 27 * SK, YC + zn * (64 - 13 * i) * SK; a, b = min(a, b), max(a, b)
                L.pole(a, b, h0 + 14, h0 + 14 + 17.5, 5, 4, None, KAMIEN, 40); L.kostka(a, b, h0 + 40, h0 + 42, 0, 3, ZAR)               # galeria widokowa i ciągła linia światła
                for t in np.linspace(.08, .97, 11 - i):                       # promienie lotki: skośne żebra od linii światła do górnej krawędzi
                    y = a + (b - a) * (t if zn > 0 else 1 - t); s = abs(y - YC) / SK; zg = np.interp(s, [20, 72 - 13 * i, 82 - 13 * i], [7.4, 10.2, 12]) * SK + h0 - 12; L.kreska([(y, h0 + 48), (y + zn * 34, zg)], 5, 4, KAMIEN)
                L.kostka(a, b, h0 + 4, h0 + 6.5, 0, 2, ZAR_C)
            # spód lotki: linia światła, którą przelatujący okręt ma nad sobą
            y0, y1 = sorted((YC + zn * 27 * SK, YC + zn * (65 - 13 * i) * SK)); z = ZC + (10 - 11 * i) * SK - .8; R.dodaj([(XF - 5, y0, z), (XF + 5, y0, z), (XF + 5, y1, z), (XF - 5, y1, z)], [(3, 2, 1, 0)], K(ZAR))


def slonce():
    """Pierścień i słońce: z daleka jasny znak w miniaturze, z bliska koło okien i złote płatki w świetle."""
    rz, rw = 26.0 * SK, 19.4 * SK; n = 72; a = 2 * math.pi * np.arange(n) / n; ko = lambda r: np.stack([YC + r * np.cos(a), ZC + r * np.sin(a)], 1)
    pr = [(rw, -58, MARMUR), (rw - 5, -52, MOS), (rw - 6, -30, ZAR), (rw - 6, 30, MOS), (rw - 5, 52, MARMUR), (rw, 58, MARMUR), (rw + 20, 76, KAMIEN), (rz - 34, 80, MARMUR), (rz - 14, 74, MOS), (rz - 8, 70, MARMUR), (rz, 46, KAMIEN), (rz, -46, MARMUR), (rz - 8, -70, MOS), (rz - 14, -74, MARMUR), (rz - 34, -80, KAMIEN), (rw + 20, -76, MARMUR)]
    R.siec(np.stack([np.concatenate([np.full((n, 1), XF + x), ko(r)], 1) for r, x, _ in pr], 1), lambda i, j: K(pr[j][2], 1.0), zu=True, zv=True, kat=30, odwroc=True)
    for x, k in ((XF - 80, -1), (XF + 80, 1)):                                # galeria okien w licu pierścienia
        L = B.czolo(x, k)
        for i in range(36):
            b0, b1 = 2 * math.pi * (i + .14) / 36, 2 * math.pi * (i + .86) / 36; r0, r1 = rw + 34, rz - 46; q = np.array([(YC + r * math.cos(b), ZC + r * math.sin(b)) for r, b in ((r0, b0), (r1, b0), (r1, b1), (r0, b1))]); L.plyta(q, 1.2, w.glazing if i % 9 else w.enamel); L.pas(q, [(-3, 0, MARMUR), (-3, 5, MARMUR), (0, 5, MARMUR), (0, 1, MARMUR)])
    rs = 13.6 * SK
    for k in (-1, 1):
        L = B.czolo(XF, k); L.krazek(YC, ZC, [(rs, 0, ZLOTO), (rs, 34, ZLOTO), (rs - 12, 40, SLONCE), (rs - 26, 40, GRA), (rs - 28, 30, SLONCE), (0, 30, SLONCE)], 48)
        for i in range(24):                                                  # płatki: złote kliny nad jasną tarczą
            b = 2 * math.pi * i / 24; c, s = math.cos(b), math.sin(b); T = B.Lico((XF + k * 30, YC, ZC), (0, -s, c), (0, c, s), (k, 0, 0)); T.plyta([(-3, 46), (3, 46), (15, rs - 32), (-15, rs - 32)], 12, ZLOTO); T.oscieze([(-3, 46), (3, 46), (15, rs - 32), (-15, rs - 32)], 0, 12, ZLOTO, do_srodka=False)
        L.krazek(YC, ZC, [(44, 30, ZLOTO), (44, 46, ZLOTO), (34, 50, SLONCE), (0, 50, SLONCE)], 24)
    for i in range(12):                                                      # szprychy między słońcem a pierścieniem
        b = 2 * math.pi * (i + .5) / 12; c, s = math.cos(b), math.sin(b); R.rura([(XF, YC + c * (rs - 6), ZC + s * (rs - 6)), (XF, YC + c * (rw + 6), ZC + s * (rw + 6))], 7, MARMUR, 6, (False, False))
    for b, d in ((45, 34), (75, 42), (105, 42), (135, 34)):                 # promienie korony
        c, s = math.cos(math.radians(b)), math.sin(math.radians(b)); T = B.Lico((XF, YC, ZC), (0, -s, c), (0, c, s), (1, 0, 0)); q = [(-26, rz - 8), (26, rz - 8), (9, d * SK), (-9, d * SK)]
        for x0, kk in ((22, 1),): T.plyta(q, x0, PORC); T.oscieze(q, -x0, x0, MOS, do_srodka=False); B.Lico((XF, YC, ZC), (0, -s, c), (0, c, s), (-1, 0, 0)).plyta(q, x0, PORC)


def napisy(s):
    """Napisy i znak na bloku; osobno, bo odbicie w osi X odwróciłoby litery."""
    for x, k in ((XA, -1),):
        x, k = s * x, s * k; L = B.czolo(x + k * 14, k); 
        L.kostka(2180, 2716, 104, 248, -40, 26, KAMIEN, 6); q = np.array([(2196, 120), (2700, 120), (2700, 232), (2196, 232)]); L.pas(q, [(-6, 26, MOS), (-6, 30, MOS), (0, 30, GRA), (0, 26, GRA)]); L.plyta(q, 26.6, LUPEK)
        M = B.Lico(L.o + L.w * 26.6, L.u, L.v, L.w); M.napis('PLANETA 21', 2448, 176, 46, w.enamel, 4)


def kotwica(s, nazwa):
    n = [0]
    def licz(co): t = R.trojkaty(); print(f'    {co}: {t - n[0]}', end='', flush=True); n[0] = t
    S.wspornik(); podstawa(); licz('podstawa'); blok(); licz('blok'); KT.but(PALETA); licz('stopa'); filar(); licz('filar'); skrzydla(); licz('skrzydła'); slonce(); licz('słońce')
    G, gn = KT.glowica(PALETA); KT.sploty(s, G, gn, MOS); KT.maszt(s, -210, MARMUR, KAMIEN); KT.siodlo(s)
    KT.harfa([sciana(0, 1.0, z)[0] + sciana(0, 1.0, z)[2] * 30 for z in np.linspace(150, 1180, 11)], np.linspace(40, 900, 11)); licz('liny'); print()
    if s < 0: B.lustro_x()
    KT.ciecz(s); napisy(s)
    return R.czesc(nazwa, 'wyroznione')
