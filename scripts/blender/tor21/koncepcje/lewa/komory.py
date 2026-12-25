# KOMORY ROZRZĄDOWE: hale pod dokami i bramą, w których zjazd z pokładu wchodzi do toru głównego.
#   wysoka (M1…M5)  nad boczną częścią sklepienie na 2590 m nad osią toru: platforma wpada tu z rury na wysokości ok. 1700 m
#   niska (PORT)    pod halą C, w przekroju tunelu poszerzonym do 5450 m
#   odmiana a — regały postojowe pustych platform dla wind; odmiana b — szyb towarowy z doku i nabrzeże przeładunkowe przy szynie kolejki
# W wysokiej ściana nad kanałem ma galerię obsługi z drzwiami i oprawami, a pod sklepieniem (odmiana a) jeździ suwnica, która przestawia platformy między regałami
# a szyną kolejki. Posadzka: tor wózków, pola odstawcze z numerami, kraty odwodnień, lampy prowadzące do śluzy. Przy torze głównym stoją tarcze manewrowe.
# Od planety stoi ta sama muszla co w tunelu, bez tablic, więc hala jest jego poszerzeniem. W drodze gracza (±1000 m od osi) nie ma słupów.
# Osie w tym pliku: x od środka przęsła, y od osi kanału, h od osi toru głównego; eksport przesuwa część na wysokości bezwzględne (−3600).
import numpy as np
import struna_muszla as SM
import rura_obrys as RO
import tunel_tn as T
from narz_lewa import *
from obudowa import Obudowa
from pylony import WALEK, podpora                                            # noqa: F401

DNO, BOK, NISKI, WYS, WARGA = -690.0, 5448.0, 800.0, 2586.0, 1724.0
R_N, R_W = 210.0, 520.0                              # promienie naroży; skrajnia pierwszego przęsła komory sięga (1900…3900, 2380)


def _luk(cy, ch, r, a0, a1, n): a = np.radians(np.linspace(a0, a1, n)); return np.column_stack([cy + r * np.cos(a), ch + r * np.sin(a)])
def obrys_niski():
    """Od posadzki przy ścianie od kosmosu, przez naroże, po płaskim stropie do klucza."""
    return np.concatenate([np.column_stack([np.full(8, BOK), np.linspace(-560, NISKI - R_N - 20, 8)]), _luk(BOK - R_N, NISKI - R_N, R_N, 0, 90, 16), np.column_stack([np.linspace(BOK - R_N - 90, 0, 60), np.full(60, NISKI)])])
def obrys_wysoki():
    """Od posadzki w górę ściany, sklepieniem do ściany nad kanałem i w dół do wargi, pod którą zaczyna się strop tunelu."""
    return np.concatenate([np.column_stack([np.full(14, BOK), np.linspace(-560, WYS - R_W - 40, 14)]), _luk(BOK - R_W, WYS - R_W, R_W, 0, 90, 16), np.column_stack([np.linspace(BOK - R_W - 80, WARGA + 250, 24), np.full(24, WYS)]), _luk(WARGA + 170, WYS - 170, 170, 90, 180, 10), np.column_stack([np.full(12, WARGA), np.linspace(WYS - 230, NISKI + 70, 12)])])


def _ob(P, y_gr, h_gr, sr, zw, okres=1892.0):
    q = Obudowa(P, [0, 1], lambda u: 0 * u, sr); u = [0.0] + [q.u_dla(h=h) for h in h_gr] + [q.u_dla(y=y) for y in y_gr]; return u


GN = _ob(obrys_niski(), (5160.0, 4300.0, 3400.0, 2500.0, 1650.0, 760.0, 78.0), (-60.0, 380.0), (2700.0, 0.0), None)
def _zn(u): t = np.clip((np.asarray(u) - GN[3]) / .05, 0, 1); return 5 + 41 * t
ON = Obudowa(obrys_niski(), GN, _zn, (2700.0, 0.0), fala=[0, 0, 0, 0, .012, -.012, .012, -.012, .010, 0], okres=1892.0)
_q = Obudowa(obrys_wysoki(), [0, 1], lambda u: 0 * u, (3600.0, 1200.0))
GW = [0.0, *[_q.u_dla(h=h) for h in (130.0, 820.0, 1420.0, 2000.0)], *[_q.u_dla(y=y) for y in (4980.0, 4100.0, 3200.0, 2300.0)], .5 * (_q.u_dla(y=2300.0) + 1) - .02, .5 * (_q.u_dla(y=2300.0) + 1) + .11, 1.0]
def _zwy(u): u = np.asarray(u); return 8 + 34 * np.clip((u - GW[5] - .01) / .05, 0, 1) * np.clip((GW[9] - .03 - u) / .05, 0, 1)
OW = Obudowa(obrys_wysoki(), GW, _zwy, (3600.0, 1200.0), fala=[0, 0, .006, -.006, .006, 0, .010, -.010, .008, 0, 0, 0], okres=1892.0)
JASNE = (KOSC, PORC, KOSC, PORC, STROP_L, STROP_L, SM.CHLODNA, STROP_L, SM.CHLODNA, PORC, KOSC)


# ── Części wspólne ──
def strop_niski(xs, wys):
    """Strop hali: w niskiej od osi po ścianę, w wysokiej tylko nad torem głównym, do wargi sklepienia."""
    if not wys: ON.lamele(xs, 1, JASNE, {1: MOS, 4: CIEPLO, 5: DZIEN_L, 7: DZIEN_L, 8: SM.DZIEN}, 1.0, (3, 2, 7, 3, 3, 3, 3, 3, 3), koniec=False); return
    y0, y1 = 70.0, WARGA + 4; g = (y0, 640.0, 1180.0, y1); f = .5 + .5 * np.cos(2 * math.pi * xs / L)
    for k in range(3):
        a, b = g[k] + (34 * f if k else 0), g[k + 1] + (34 * f if k < 2 else 0); a, b = np.broadcast_to(a, xs.shape), np.broadcast_to(b, xs.shape); u = np.linspace(0, 1, 4); Y = a[:, None] * (1 - u) + b[:, None] * u; H = NISKI - 44 + 40 * u - (0 if k < 2 else 0)
        siec_ku(np.stack([np.broadcast_to(xs[:, None], Y.shape), Y, np.broadcast_to(H, Y.shape)], 2), SM.CHLODNA if k != 1 else STROP_L, (0, 0, -1), kat=40)
        if k < 2: Q = np.stack([np.column_stack([xs, b, np.full(len(xs), NISKI - 4 - h)]) for h in (0, 6, 34, 40)], 1); m = (GRA, SM.DZIEN, MOS); siec_ku(Q, lambda i, j: m[j], (0, -1, 0), kat=20)
    # warga: gruby gzyms z porcelany, od dołu i od strony hali biegnie po nim światło
    pr = [(WARGA - 60, NISKI - 4, KOSC), (WARGA - 60, NISKI - 40, MOS), (WARGA - 54, NISKI - 46, PORC), (WARGA + 6, NISKI - 46, CIEPLO_S), (WARGA + 20, NISKI - 46, PORC), (WARGA + 44, NISKI - 40, PORC), (WARGA + 58, NISKI - 16, MOS), (WARGA + 60, NISKI - 4, PORC), (WARGA + 56, NISKI + 40, PORC), (WARGA + 26, NISKI + 62, MOS), (WARGA + 14, NISKI + 66, GRA), (WARGA, NISKI + 70, KOSC)]
    profil_x(pr, xs, lambda q: np.stack([0 * q[:, 0], np.where(q[:, 1] > WARGA + 40, 1.0, 0.0) - (q[:, 1] < WARGA - 55), np.where(q[:, 2] < NISKI - 38, -1.0, .3 * (q[:, 1] > WARGA + 20))], 1), 25)


def posadzka(xs):
    """Posadzka: od planety jak w tunelu, od kosmosu pola z funkcją, wszystkie płaskie, bo przesuwa się nad nimi szyna gracza."""
    T.tasma_planety(); z = DNO + .5
    pr = [(490, TAFLA), (606, MOS), (610, KAMIEN_C), (1180, KAMIEN), (2300, KAMIEN_J), (2380, KAMIEN), (3560, KAMIEN_C), (4236, KAMIEN_J), (4960, TYT), (4980, FARBA_Z), (4985, TYT), (5010, POKLAD), (BOK, POKLAD)]; profil_x([(y, DNO, m) for y, m in pr], np.linspace(-POL, POL, 5), (0, 0, 1), 5)
    for y in (640, 4150):                                                    # kraty odwodnienia i kanał kablowy przy szynie kolejki
        for i in range(16): x = -POL + (i + .5) * L / 16; pole_z(x - 55, x + 55, y, y + 30, z, w.vent)
        for d in (-4, 34): pole_z(-POL, POL, y + d - 1.5, y + d + 1.5, z + .1, MOS)
    for y in (900, 948): pole_z(-POL, POL, y - 2.2, y + 2.2, z + .4, SAT)    # tor wózków serwisowych
    for x in np.arange(-POL + 14.8, POL, 59.125): pole_z(x - 4, x + 4, 886, 962, z, TYT)
    for y in (1180, 2300, 3560): pole_z(-POL, POL, y - 3, y + 3, z, FARBA)
    for i in range(4):                                                       # pola odstawcze pustych platform: dwa rzędy, w każdym numer i linia postoju
        a, b = -POL + i * 473.0, -POL + (i + 1) * 473.0; m = (a + b) / 2
        for y0, y1, n in ((1290, 2190, 'BCDE'[i]), (2480, 3470, 'HKOX'[i])): ramka_z(a + 24, b - 24, y0, y1, z, 7, FARBA, 80); malowany(n, m, (y0 + y1) / 2, z, 210, FARBA, 1.35); [pole_z(q - 4, q + 4, y0 + 120, y1 - 120, z, FARBA_Z) for q in (a + 40, b - 40)]; T.lampy_posadzki((a + 60, a + 92, b - 92, b - 60), y0 - 42, z + .2)
        for q in (-177.4, -59.1, 59.1, 177.4): pole_z(m + q - 34, m + q + 34, 3846, 3854, z, FARBA_T); pole_z(m + q - 20, m + q + 20, 2338, 2342, z, FARBA)      # oś drogi wozów
    T.lampy_posadzki(np.arange(-POL + 59.125, POL, 118.25), 4212, z + .2, TURKUS_S, 14, 4)      # lampy wzdłuż szyny kolejki, ku śluzie
    for x, y, dl in ((-560, 3760, 30), (-300, 3790, 22), (420, 3740, 34), (700, 2360, 26), (-640, 924, 28), (260, 924, 34), (306, 924, 18)): szyny.wozek(x, y, DNO, dl)
    for x in (-473.0, 473.0):                                                # tarcze manewrowe przy klindze toru głównego, światła w obie strony
        for y in (560.0, -560.0):
            kostka(x - 8, x + 8, y - 13, y + 13, DNO, DNO + 10, KOSC, 2); kostka(x - 5, x + 5, y - 11, y + 11, DNO + 10, DNO + 40, TYT, 3)
            for zn in (-1, 1): F = czolo(x + zn * 5.3, zn); F.krazek(y, DNO + 32, [(5, 0, MOS), (4, 1, w.soft), (0, 1, w.soft)], 8); F.krazek(y, DNO + 19, [(5, 0, MOS), (4, 1, ZIELEN), (0, 1, ZIELEN)], 8)


def cokol(xs):
    """Dół ściany od kosmosu: cokół z żaluzjami, nad nim galeria obsługi i linia światła."""
    F = bok(BOK, -1); n = 16
    profil_x([(BOK - 74, DNO, KOSC), (BOK - 70, DNO + 40, PORC), (BOK - 26, DNO + 96, MOS), (BOK - 24, DNO + 102, GRA), (BOK, DNO + 104, TECHN), (BOK, -562, MOS), (BOK - 3, -556, GRA)], (-POL, POL), (0, -1, .3), 20)
    for i in range(n): x = -POL + (i + .5) * L / n; kostka(x - 26, x + 26, BOK - 70, BOK - 62, DNO + 6, DNO + 30, TECHN, 2) if i % 4 else kostka(x - 14, x + 14, BOK - 78, BOK - 60, DNO, DNO + 46, PORC, 4)


def wspolne(wys):
    xs = np.linspace(-POL, POL, 17); posadzka(xs); T.muszla_planety(xs); T.klucz_toru(); T.cokol_planety(); T.zebro_planety(); strop_niski(xs, wys); cokol(xs)
    if wys:
        OW.lamele(xs, 1, JASNE, {1: MOS, 3: MOS, 5: CIEPLO, 6: DZIEN_L, 8: DZIEN_L, 10: MOS}, 1.0, (2, 2, 2, 2, 7, 3, 3, 3, 6, 2, 2), koniec=False)
        for i, x in enumerate((-709.5, -236.5, 236.5, 709.5)): OW.zebro(x, 40 if i % 2 else 26, 64 if i % 2 else 40, ZLOTO if i == 1 else MOS, 1, 0.0, 1.0, 44, dodatek=26)
        galeria_kanalu(); oprawy_sklepienia()
    else:
        for i, x in enumerate((-709.5, -236.5, 236.5, 709.5)): ON.zebro(x, 34 if i == 2 else 22, 50 if i == 2 else 32, SM.CIEPLA if i == 2 else MOS, 1, 0.0, 1.0, 40, dodatek=10)
    T.ekran_planety(jest=False); return {}               # w komorze tylko porcelana: hala stoi także w lustrze, a treść ma tablica w jej wylocie


GALERIA = 1016.0
def galeria_kanalu():
    """Ściana nad kanałem, po prawej ręce wjeżdżającego: galeria obsługi z balustradą na łukowych wspornikach, drzwi do pomieszczeń pod kanałem, nad nimi oprawy, wyżej
    dwa przewody powietrza z odejściami do kratownic. Wystaje najwyżej 96 m, więc nie sięga skrajni."""
    y0, g = WARGA + 8.0, GALERIA; kostka(-POL, POL, y0, y0 + 84, g - 12, g, KOSC, 4, True); kostka(-POL, POL, y0 + 78, y0 + 88, g - 15, g + 3, MOS, 2, True); porecz([(-POL, y0 + 80), (POL, y0 + 80)], g + 3, 4.6, 24, SAT, False); F = bok(y0 + 2, 1)
    for x in np.arange(-POL + 59.125, POL, 118.25): pletwa([(y0, g - 12), (y0 + 74, g - 12), *[tuple(q) for q in luk_wkl((y0 + 8, g - 92), (y0 + 74, g - 14), 4)[::-1]], (y0, g - 100)], x, 13, PORC, KOSC)
    for i, x in enumerate((-827.75, -473.0, -118.25, 118.25, 473.0, 827.75)):
        if i in (1, 4): F.kostka(x - 62, x + 62, g, g + 118, 0, 14, PORC, 8); F.kostka(x - 48, x - 2, g + 2, g + 96, 14, 17, TECHN_J, 3); F.kostka(x + 2, x + 48, g + 2, g + 96, 14, 17, TECHN_J, 3); F.kostka(x - 40, x + 40, g + 103, g + 110, 14, 18, BURSZTYN if i == 1 else TURKUS_S, 1)      # drzwi podwójne
        else: F.kostka(x - 22, x + 22, g, g + 76, 0, 11, KOSC, 5); F.kostka(x - 17, x + 17, g + 2, g + 68, 11, 14, TECHN_J, 2)
        kinkiet(F, x + (88 if i in (1, 4) else 52), g + 74, 4200, sz=9)
    for y, h, r, m in ((y0 + 40, g + 600, 34, PORC), (y0 + 32, g + 524, 22, KOSC)): rura_x(y, h, r, m, np.linspace(-POL, POL, 9), 10); [rura_x(y, h, r + 4, MOS, (x - 8, x + 8), 10) for x in np.arange(-POL + 118.25, POL, 236.5)]
    for x in (-473.0, 0.0, 473.0): zaluzja(F, x, g + 330, 88, 66, 7, 0, 12); [rura_p([(x + d, y0 + 38, g + 584), (x + d, y0 + 30, g + 470), (x + d, y0 + 18, g + 408)], 15, KOSC, 8) for d in (-44, 44)]
    for x in (-473.0, 473.0): reflektor((x, y0 + 130, g + 700), (0, -.62, .78), 3000)


def oprawy_sklepienia():
    """Lampy pod sklepieniem: duże talerze na wysięgnikach, po dwa na przęsło w każdym rzędzie; na posadzce i ścianach zostają po nich plamy światła."""
    for i, (x, y) in enumerate(((-473.0, 2560.0), (473.0, 2560.0), (-236.5, 4180.0), (709.5, 4180.0))): R.toczenie((x, y, WYS - 34), (0, 0, -1), [(0, 12, KOSC), (40, 12, KOSC), (46, 60, PORC), (58, 74, MOS), (62, 74, GRA), (62, 64, CIEPLO), (62, 0, CIEPLO)], PORC, 18, 40); reflektor((x, y, WYS - 104), (0, 0, -1), 20000)


def suwnica(x=-120.0):
    """Suwnica pomostowa pod sklepieniem: dwa dźwigary od ściany nad kanałem do ściany od kosmosu, wózek z trawersą i podwieszoną pustą platformą. Spód dźwigarów ma 2404 m
    nad osią toru, powyżej skrajni wjazdu; ciężar wisi za nią, nad szyną kolejki."""
    a, b = WARGA + 44.0, BOK - 40.0; h0, h1 = 2406.0, 2500.0; t = np.linspace(0, 1, 15); ys = a + (b - a) * t; sp = h0 + 34 * (np.abs(2 * t - 1) ** 3)
    for y, zn in ((a + 6, 1), (b - 6, -1)): kostka(-900, 900, y - 15, y + 15, h1 - 16, h1 + 4, TYT, 3, True); kostka(-900, 900, y - 4, y + 4, h1 + 4, h1 + 12, SAT); [pletwa([(y - zn * 22, h1 - 16), (y + zn * 26, h1 - 16), (y - zn * 22, h1 - 92)], q, 16, PORC, KOSC) for q in np.linspace(-827.75, 827.75, 8)]
    for d in (-62, 62):
        pletwa([*zip(ys, sp), *zip(ys[::-1], 0 * ys + h1 + 34)], x + d, 34, PORC, KOSC, 14); [czolo(x + d + s * 17.4, s).kreska([(q, r + 12) for q, r in zip(ys, sp)], 5, 2, MOS) for s in (1, -1)]
        for k in range(6): y = a + 300 + k * (b - a - 600) / 5; czolo(x + d + math.copysign(17.4, d), math.copysign(1, d)).krazek(y, h1 - 14, [(26, 0, MOS), (24, 3, MOS), (18, .8, GLEBIA), (0, .8, GLEBIA)], 10)
    for y in (a + 6, b - 6): kostka(x - 112, x + 112, y - 24, y + 24, h1 + 10, h1 + 40, KOSC, 6, True); [w.drum(x + q, y, h1 + 2, 9, 12, TYT, 10) for q in (-88, -52, 52, 88)]
    y = 4700.0; kostka(x - 92, x + 92, y - 74, y + 74, h1 + 34, h1 + 62, TECHN_J, 8, True); kostka(x - 30, x + 30, y - 40, y + 40, h1 - 40, h1 + 34, TYT, 4, True); kostka(x - 22, x - 12, y - 76, y + 76, h1 + 40, h1 + 50, BURSZTYN)
    for p in (-120, 120):
        for q in (-44, 44): rura_p([(x + p * .3, y + q * .5, h1 - 34), (x + p, y + q, 2176)], 2.6, GRA, 4)
    kostka(x - 170, x + 170, y - 52, y + 52, 2160, 2178, ZOLTY, 5, True); plaszczka(x, y, 2098, 400, 270, spod=True); [rura_p([(x + p, y + s * 62, 2166), (x + p, y + s * 118, 2150), (x + p, y + s * 104, 2106)], 7, MOS, 6) for p in (-104, 104) for s in (1, -1)]


def podloz(ws): return {k: przesun(q, 0, 0, -3600.0) for k, q in ws.items()}


# ── Odmiana a: regały postojowe ──
def plaszczka(x, y, h, dl, szer, m=PORC, spod=False):
    """Pusta platforma na postoju: wydłużone porcelanowe ciało ze złożonymi palcami i czerwoną lampą rufy."""
    st = np.array([-.5, -.46, -.30, -.05, .22, .42, .5]); b = np.array([.16, .34, .50, .50, .42, .20, .03]); g = np.array([10, 20, 26, 28, 24, 14, 5.0]); a = np.radians(np.array([0, 40, 75, 105, 140, 180]))
    siec_ku([np.column_stack([np.full(6, x + s * dl), y + b_ * szer * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .7, h + g_ * np.sin(a)]) for s, b_, g_ in zip(st, b, g)], lambda i, j: MOS if j in (0, 4) else GLEBIA if j == 2 and 1 < i < 5 else m, lambda q: np.stack([0 * q[:, 0], (q[:, 1] - y) * .3, 0 * q[:, 0] + 30], 1), kat=30)
    if spod: wielobok([(x + s * dl, y + b_ * szer, h) for s, b_ in zip(st, b)] + [(x + s * dl, y - b_ * szer, h) for s, b_ in zip(st[::-1], b[::-1])], KOSC, (0, 0, -1))      # widziana od dołu
    for s in (1, -1):
        for u in (-.30, 0.0, .28): rura_p([(x + u * dl, y + s * szer * .34, h + 16), (x + u * dl + 10, y + s * szer * .46, h + 44), (x + u * dl + 34, y + s * szer * .30, h + 62)], 5.0, KOSC, 4)
    kostka(x - dl * .5 - 2, x - dl * .5 + 3, y - szer * .10, y + szer * .10, h + 3, h + 10, BURSZTYN)


REGAL_Y, REGAL_H = (5024.0, BOK), (-250.0, 170.0, 590.0)
def regaly(poziomy=REGAL_H):
    """Dwie wieże regałów po trzy poziomy: na każdej półce krótki tor i miejsce na platformę małego statku; obok pusta półka z podniesionym chwytem."""
    y0, y1 = REGAL_Y; pelne = {(0, 0): (520, 300), (0, 2): (400, 280), (1, 1): (540, 310), (1, 2): (306, 250)}
    for k, c in enumerate((-473.0, 473.0)):
        for x in (c - 330, c + 330):
            w.block(x, y0 + 26, DNO, 44, 52, poziomy[-1] + 250 - DNO, PORC, 10); w.block(x, y1 - 60, DNO, 44, 60, poziomy[-1] + 250 - DNO, KOSC, 8); F = bok(y0 - .5, -1); F.kostka(x - 5, x + 5, DNO + 60, poziomy[-1] + 200, 0, 2.4, MOS); reflektor((x + (120 if x < c else -120), y0 - 40, DNO + 50), (0, .5, 1), 1500); kostka(x - 27, x + 27, y0 - 4, y0 + 58, poziomy[-1] + 250, poziomy[-1] + 262, MOS, 4)
        for i, h in enumerate(poziomy):
            kostka(c - 352, c + 352, y0 + 4, y1, h - 26, h, KOSC, 0, True); kostka(c - 352, c + 352, y0 - 4, y0 + 6, h - 24, h + 4, MOS, 2, True); pasek_x((c - 306, c + 306), (y0 - 4.4, h - 18), (y0 - 4.4, h - 11), TURKUS_S if (k, i) in pelne else KOSC, (0, -1, 0)); pasek_x((c - 300, c + 300), (y0 + 60, h - 26.4), (y0 + 74, h - 26.4), CIEPLO_S, (0, 0, -1)); reflektor((c, y0 + 90, h - 30), (0, .3, -1), 420)
            for d in (-58, 58): kostka(c - 320, c + 320, (y0 + y1) / 2 + d - 7, (y0 + y1) / 2 + d + 7, h, h + 7, TYT)
            if (k, i) in pelne: dl, sz = pelne[k, i]; plaszczka(c + (30 if k else -20), (y0 + y1) / 2, h + 8, dl, sz)
            else: rura_p([(c + 200, y1 - 60, h + 30), (c + 150, y1 - 190, h + 120), (c + 60, y1 - 240, h + 90)], 9, ZOLTY, 6, (True, True)); kostka(c + 44, c + 76, y1 - 262, y1 - 218, h + 66, h + 90, TYT, 4, True)
        for x in (c - 330, c + 330): rura_p([(x, y0 + 26, poziomy[0] - 30), (x + (60 if x < c else -60), y0 + 26, DNO + 60)], 9, MOS, 5)


def szafy_a(wys):
    """Nad regałami galeria sterowni i żaluzje wentylacji, między regałami winda platform."""
    F = bok(BOK - 12, -1); gora = REGAL_H[-1] if wys else REGAL_H[1]
    if wys:
        for x in (-709.5 + 118, 0.0, 709.5 - 118):
            for h0 in (1145, 1675): zaluzja(F, x, h0, 82, 100, 8, 0, 12)
    kostka(-84, 84, REGAL_Y[0] + 30, BOK - 12, DNO, DNO + 34, POKLAD, 4)      # stół windy między regałami
    for x in (-78, 78): w.block(x, REGAL_Y[0] + 150, DNO, 26, 40, (gora + 330) - DNO, TYT, 6); F2 = bok(REGAL_Y[0] + 129.5, -1); F2.kostka(x - 2.5, x + 2.5, DNO + 40, gora + 300, 0, 1.5, TURKUS_S)
    kostka(-92, 92, REGAL_Y[0] + 120, REGAL_Y[0] + 180, gora + 330, gora + 372, PORC, 6, True)


# ── Odmiana b: szyb towarowy ──
SZYB = (-235.0, 235.0, 5020.0, 5400.0)
def kontener(x, y, h, dl, k, os='x'):
    """Kontener towarowy: skrzynia z żebrami i jasnymi narożami; 118 albo 59 m, trzy barwy frachtu."""
    b, g = 27.0, 30.0; m = (w.ochre, TECHN_J, BRAZ, KOSC)[k % 4]; a = dl / 2; t = lambda p, q, r: (x + p, y + q, h + r) if os == 'x' else (x + q, y + p, h + r)
    v = [t(sx * a, sy * b, z) for z in (0, 2 * g) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; R.dodaj(v, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)] if os == 'x' else [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3), (7, 6, 5, 4), (0, 1, 2, 3)], K(m), None, 1)
    for u in np.linspace(-a, a, 4):
        q = [t(u - 2, 0, 0), t(u + 2, 0, 0)]; lo, hi = (min(q[0][0], q[1][0]), max(q[0][0], q[1][0])) if os == 'x' else (min(q[0][1], q[1][1]), max(q[0][1], q[1][1])); (kostka(lo, hi, y - b - 1.5, y + b + 1.5, h - 1, h + 2 * g + 1.5, TYT, 0, True) if os == 'x' else kostka(x - b - 1.5, x + b + 1.5, lo, hi, h - 1, h + 2 * g + 1.5, TYT, 0, True))


def szyb_towarowy(gora, wys):
    """Otwarty szyb z czterech słupów: dwie taśmy windowe, kontenery na paletach, na dole nabrzeże z suwnicą, która kładzie je na platformy kolejki."""
    x0, x1, y0, y1 = SZYB
    for x in (x0, x1):
        for y in (y0 + 24, y1 - 24): w.block(x, y, DNO, 46, 46, gora - DNO, PORC if y < 5200 else KOSC, 10)
        F = bok(y0 + .5, -1); [kinkiet(F, x, h, 900, sz=9) for h in np.arange(DNO + 380, gora - 200, 592.0)]; F.kostka(x - 12, x - 8, DNO + 40, gora - 20, 0, 3, MOS); F.kostka(x + 8, x + 12, DNO + 40, gora - 20, 0, 3, MOS)
    kr = 296.0; n = int((gora + 250) // kr)
    for i in range(n + 1):                                                   # obręcze i stężenia
        h = gora - 60 - i * kr
        if h < -260: break
        for y in (y0 + 24, y1 - 24): kostka(x0, x1, y - 11, y + 11, h - 14, h + 14, KOSC, 3, True)
        for x in (x0, x1): kostka(x - 11, x + 11, y0 + 24, y1 - 24, h - 14, h + 14, KOSC, 3, True)
        if i % 2 == 0: [pasek_x((x - 26, x + 26), (y0 + 12.6, h - 4), (y0 + 12.6, h + 4), TURKUS_S, (0, -1, 0)) for x in (-140, 0, 140)]
        if h - kr > -260:
            for x in (x0, x1): rura_p([(x, y0 + 24, h), (x, y1 - 24, h - kr)], 6, SAT, 5)
    kostka(-7, 7, y1 - 40, y1 - 20, DNO, gora, TYT)                          # maszt środkowy z napędem taśm
    r = np.random.default_rng(23)
    for t, x in enumerate((-112.0, 112.0)):
        for dx in (-82, 82): kostka(x + dx - 3, x + dx + 3, 5206, 5214, -150, gora, GRA)
        h = -70.0 + 120 * t
        while h < gora - 160:
            kostka(x - 92, x + 92, 5118, 5302, h - 12, h, TYT, 2, True); kostka(x - 92, x + 92, 5114, 5118, h - 10, h - 4, BURSZTYN if t else TURKUS_S, 0, True)
            if r.random() < .82:
                for j, y in enumerate((5160.0, 5262.0)): kontener(x, y, h, 150.0, int(r.integers(4)))
            h += 340 + 60 * r.random()
    # nabrzeże: stół na wysokości platform kolejki, dwie suwnice sięgające nad jej szynę
    hs = -262.0; kostka(-620, 620, 5016, BOK - 20, DNO, hs - 24, TECHN, 0); kostka(-630, 630, 5008, BOK - 20, hs - 24, hs, KOSC, 5); P = Lico((0, 0, hs), (1, 0, 0), (0, 1, 0), (0, 0, 1)); P.plyta([(-624, 5012), (624, 5012), (624, BOK - 20), (-624, BOK - 20)], .3, POKLAD); P.kostka(-624, 624, 5010, 5017, .3, 1.6, ZOLTY); F = bok(5007.5, -1); [F.kostka(q - 30, q + 30, hs - 16, hs - 9, 0, 1, TURKUS_S) for q in np.linspace(-560, 560, 8)]; [F.kostka(x - 40, x + 40, DNO + 30, hs - 50, -8.5, -3, TECHN_J, 3) for x in np.linspace(-560, 560, 12)]
    w0 = 10 if wys else 116                                                  # w hali PORTU nie ma szyny kolejki, a gracz przejeżdża do 4985 m od osi: suwnice stoją cofnięte nad nabrzeże
    for x in (-430.0, 430.0):
        for y in (5052, 5330): w.block(x, y, hs, 34, 34, 330, ZOLTY, 6)
        kostka(x - 24, x + 24, 4890 + w0, 5380, hs + 330, hs + 372, PORC, 6, True); kostka(x - 26, x + 26, 4886 + w0, 4892 + w0, hs + 334, hs + 368, BURSZTYN, 0, True); kostka(x - 30, x + 30, 4930 + w0, 4986 + w0, hs + 300, hs + 330, TECHN_J, 4, True)
        for d in (-16, 16): rura_p([(x + d, 4958 + w0, hs + 302), (x + d, 5100, hs + 180)][:1] + [(x + d, 4958 + w0, hs + 226)], 1.8, GRA, 4)
        kostka(x - 34, x + 34, 4936 + w0, 4980 + w0, hs + 214, hs + 226, ZOLTY, 3, True)
    for i, (x, y) in enumerate(((-330, 5130), (-330, 5230), (330, 5130), (330, 5330), (-540, 5330), (540, 5200), (-540, 5210))): kontener(x, y, hs + 1, 118.0, i + 1); (kontener(x, y, hs + 62, 118.0, i + 2) if i % 3 == 0 else None)
    if wys: F = bok(BOK - 12, -1); [zaluzja(F, x, h, 90, 130, 9, 0, 12) for x in (-590, 590) for h in (1130, 1690)]


def komora(wys, b):
    e = wspolne(wys)
    if b: szyb_towarowy(WYS - 20 if wys else NISKI - 10, wys)
    else: regaly(REGAL_H if wys else REGAL_H[:2]); szafy_a(wys); suwnica() if wys else None
    return podloz({'bryla': zbierz_bufor(f'komora {"wysoka" if wys else "niska"} {"b" if b else "a"}'), **e})


# ── Ściany czołowe ──
def _zewn(wys):
    """Obrys ściany: cały przekrój hali z zapasem 60 m."""
    d = 60.0; g = [(-2860, DNO - 10), (BOK + d, DNO - 10)]; return np.array(g + ([(BOK + d, WYS + d), (WARGA - 80, WYS + d), (WARGA - 80, NISKI + d)] if wys else [(BOK + d, NISKI + d)]) + [(-2860, NISKI + d)], float)


def _opaska(F, q, sz=90.0, h=26.0, zamknieta=False):
    F.pas(q, [(-sz, 0, KOSC), (-sz, h * .6, PORC), (-sz * .7, h, PORC), (-sz * .34, h, MOS), (-sz * .28, h * .8, GRA), (-sz * .24, h * .5, ZLOTO), (-sz * .10, h * .5, GRA), (-sz * .06, h * .7, MOS), (0, h * .7, MOS), (0, -20, MOS)], zamknieta, 24, not zamknieta)


def _lico_hali(F, wys, wolne):
    """Mur czołowy poza otworami: `wolne` = [(y0, y1, h0, h1)]. Stojące lamele między pilastrami, co druga kondygnacja z żaluzją albo linią światła;
    ton zmienia się całymi rzędami, nie płytkami, więc z toru widać spokojną ścianę, a nie szachownicę."""
    r = np.random.default_rng(31)
    for y0, y1, h0, h1 in wolne:
        n, k = max(1, round((y1 - y0) / 236)), max(1, round((h1 - h0) / 330)); du, dv = (y1 - y0) / n, (h1 - h0) / k
        for j in range(k):
            a, b = h0 + j * dv, h0 + (j + 1) * dv; m = (KOSC, PORC, KOSC)[j % 3]
            for i in range(n):
                u0, u1 = y0 + i * du + 14, y0 + (i + 1) * du - 14; ton = .97 + .05 * r.random()
                for q in range(3): c, d = u0 + q * (u1 - u0) / 3 + 2.5, u0 + (q + 1) * (u1 - u0) / 3 - 2.5; F.kostka(c, d, a + 20, b - 20, 0, 9 if q == 1 else 5, K(m, ton), 4)
                if j == (1 if k > 2 else 0) and i % 4 == 1 and dv > 180: zaluzja(F, (u0 + u1) / 2, (a + b) / 2, (u1 - u0) * .32, dv * .20, 6, 9, 9)
            F.kostka(y0, y1, b - 13, b + 3 if j < k - 1 else b, 0, 15, MOS if j % 2 else KOSC, 4)
            if j == 0: [kinkiet(F, y0 + i * du, a + 46, 4600, sz=10) for i in range(1, n, 3)]
        for i in range(n + 1): u = min(max(y0 + i * du, y0 + 12), y1 - 12); F.kostka(u - 12, u + 12, h0, h1, 0, 24, PORC, 6)


def czolo_zachodnie(wys):
    """Ściana, przez którą wchodzi tor główny, rura gracza i (w wysokiej) rura kolejki."""
    # przed komorą PORTU stoi węższa nawa Akweduktu, a tuż obok biegnie tunel boczny gracza (do 2985 m od osi): otwór toru głównego nie ma tam wnęk
    tun = T.pelny_obrys() if wys else np.concatenate([[(-2560, DNO), (T.SC, DNO), (T.SC, T.NAD)], T.pelny_obrys()[4:]]); zew = _zewn(wys); otw = [tun]; pierscienie = []
    if wys:
        # rura gracza przecina ścianę na dwóch wysokościach (zjazd stromy 29,6° i długi 21,8°): otwór mieści obie, resztę zakrywa kołnierz
        t = np.linspace(0, 2 * math.pi, 48, endpoint=False); f = lambda a, b, cy, ch, e: np.column_stack([cy + a * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / e), ch + b * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / e)])
        g = f(1184, 848, 2905.0, 1708.0, 7.0); g[:, 0] = np.clip(g[:, 0], WARGA + 4, None); k = f(252, 392, 4700.0, 2142.0, 7.0); otw += [g, k]; pierscienie = [(g, 60.0), (k, 40.0)]
    else:
        g = np.concatenate([[(2900, DNO - 9), (5080, DNO - 9)], np.array([(3990 + y, h) for y, h in RO.caly(26) * (1.03, 1.02) if h > DNO + 20])]); g[2:, 0] = np.clip(g[2:, 0], 2830, 5170); otw += [g]; pierscienie = [(g[1:], 60.0)]
    for x, kier in ((14.0, 1), (-14.0, -1)):
        F = czolo(x, kier); F.plyta(zew, 0, KOSC, otw)
        if kier < 0: continue
        for q in otw: F.oscieze(q, -28, 0, KOSC)
        if not wys: F.oscieze(g, -175, -28, [KAMIEN] + [KOSC] * (len(g) - 1)); siec_ku([[(-2, y, h) for h in (DNO - 10, DNO + .3)] for y in (2836, 5164)], TYT, (-1, 0, 0))      # rura dochodzi tu pod kątem 5°: od strony kanału kończy się 100 m przed ścianą i ten rękaw zamyka szparę
        _opaska(F, np.concatenate([tun[3:], tun[:1]]), 80.0, 30.0)
        for q, sz in pierscienie: _opaska(F, q if wys else q[q[:, 0] > 2900], sz, 34.0, bool(wys))      # od strony toru głównego między otworami jest tylko wąski słup, opaska by na nim zwisała
        if wys:
            for q in otw[1:]: F.pas(q, [(0, 20, MOS), (26, 6, GRA), (60, -10, GRA)], True, 20); F.pas(q, [(0, 19, MOS), (26, 5, GRA), (60, -11, GRA)], True, 20, False, False)      # kołnierz z gumy i stali między ścianą a rurą
            _lico_hali(F, wys, [(2860, 5010, DNO + 20, 760), (5040, BOK - 10, DNO + 20, 2300), (WARGA + 90, 4400, 2570, WYS)])
        else: _lico_hali(F, wys, [(5250, BOK - 6, DNO + 20, 700)])
    return podloz({'bryla': zbierz_bufor(f'komora czoło {"wysokie" if wys else "niskie"}')})


def wylot(wys):
    """Ściana, za którą hala zwęża się do tunelu: opaska wokół przejazdu, ekran nad nim, dyspozytornia z balkonem."""
    tun = T.pelny_obrys(); zew = _zewn(wys); e = None
    for x, kier in ((-14.0, -1), (14.0, 1)):
        F = czolo(x, kier); F.plyta(zew, 0, KOSC, [tun])
        if kier > 0: F.oscieze(tun, -28, 0, KOSC); continue
        _opaska(F, np.concatenate([tun[3:], tun[:1]]), 100.0, 40.0); _lico_hali(F, wys, [(3080, BOK - 10, DNO + 20, 130), (2800, BOK - 10, 150, 700)] + ([(WARGA + 20, BOK - 10, 1420, WYS - 30), (WARGA + 20, 2140, 900, 1400), (4760, BOK - 10, 900, 1400)] if wys else []))
        c, h0, b, wy = (3450.0, 960.0, 1120.0, 330.0) if wys else (4120.0, 250.0, 900.0, 260.0)      # ekran: nazwa kierunku i czas; patrzący z toru ma +y po lewej
        F.kostka(c - b - 60, c + b + 60, h0 - 60, h0 + wy + 60, 0, 34, PORC, 14); F.pas(np.array([(c - b, h0), (c + b, h0), (c + b, h0 + wy), (c - b, h0 + wy)], float), [(-26, 34, MOS), (-26, 46, PORC), (-10, 50, MOS), (-4, 46, GRA), (0, 36, GRA)]); [F.kostka(c - b + i * 2 * b / 6 - 1, c - b + i * 2 * b / 6 + 1, h0, h0 + wy, 36, 37.6, GRA) for i in range(1, 6)]; T.brama_sygnalowa(-86.0); F.kostka(c - b - 50, c + b + 50, h0 - 76, h0 - 62, 0, 44, CIEPLO, 3)
        X_ = -14.0 - 36.5; e = ekran((X_, c + b, h0), (X_, c - b, h0), (X_, c - b, h0 + wy), (X_, c + b, h0 + wy))
        kostka(X_ - 40, -14, c - b * .5, c + b * .5, h0 - 150, h0 - 128, KOSC, 4, True); F.kostka(c - b * .46, c + b * .46, h0 - 128, h0 - 84, 0, 4, w.soft); porecz([(X_ - 36, c - b * .5), (X_ - 36, c + b * .5)], h0 - 128, 3.0, 30, SAT, False)
        for i in range(12): u = c + b * .5 * (i - 5.5) / 6; F.kostka(u - 3, u + 3, h0 - 128, h0 - 82, 0, 9, PORC, 1)
    return podloz({'bryla': zbierz_bufor(f'komora wylot {"wysoka" if wys else "niska"}'), 'ekran-cel': e})


# ── Wrota kolejki ──
def wrota_kolejki():
    """Śluza na końcu szyny kolejki w komorze M: portal w murze między posadzką a ścianą, wrota i lampy. x = 0 na końcu szyny, wjazd od −x, y od jej osi."""
    y0, y1, h1 = -330.0, 748.0, 520.0; F = czolo(0.0, -1); ot = np.array([(-222, DNO + 20), (222, DNO + 20), (222, 20), *_luk(0, 20, 1, 0, 180, 13) * (222, 150) + (0, 20 - 150 * 20)], float); ot = np.concatenate([[(-222, DNO + 20), (222, DNO + 20)], np.column_stack([222 * np.cos(np.linspace(0, math.pi, 15)), 40 + 150 * np.sin(np.linspace(0, math.pi, 15))])])
    F.plyta([(y0, DNO), (y1, DNO), (y1, h1), (y0, h1)], 0, KOSC, [ot]); _opaska(F, np.concatenate([ot[1:], ot[:1]]), 60.0, 24.0); F.oscieze(ot, -90, 0, [GRA] + [KOSC] * (len(ot) - 1)); D = czolo(90.0, -1); D.plyta(ot, 0, TECHN)
    for s in (1, -1):
        a, b = sorted((s * 4, s * 214)); D.kostka(a, b, DNO + 24, 60, 0, 14, PORC, 6); [D.kostka(a + 14, b - 14, DNO + 44 + i * 172, DNO + 196 + i * 172, 14, 19, TECHN_J, 4) for i in range(4)]; D.kostka(*sorted((s * .6, s * 4)), DNO + 24, 60, 4, 16, ZLOTO); F.kostka(s * 160 - 34, s * 160 + 34, 236, 250, 0, 16, BURSZTYN, 3)
    kostka(0, 200, y0, y1, h1, h1 + 26, PORC, 0, True); kostka(-26, 204, y0 - 14, y1, h1 + 26, h1 + 40, MOS, 0, True); L_ = bok(y0, -1); L_.plyta([(0, DNO), (200, DNO), (200, h1), (0, h1)], 0, KOSC); [L_.kostka(20 + i * 60, 60 + i * 60, DNO + 60 + j * 230, DNO + 250 + j * 230, 0, 6, TECHN_J, 3) for i in range(3) for j in range(5)]; T_ = czolo(200.0, 1); T_.plyta([(y0, DNO), (y1, DNO), (y1, h1), (y0, h1)], 0, KOSC)
    for u in np.arange(300, 740, 118): F.kostka(u - 50, u + 50, DNO + 30, h1 - 40, 0, 7, TECHN_J if u % 236 else KOSC, 4)
    F.kostka(y0, y1, h1 - 26, h1 - 14, 0, 12, CIEPLO); return zbierz_bufor('wrota kolejki')
