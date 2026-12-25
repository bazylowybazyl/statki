# STYK NAWY RAMPY PORTU Z KOMORĄ PORTU (km 43,5) i posadzka między nawą a rurą gracza (km 13…43).
# Nawa to bryły „Akweduktu”: szyna główna leży w niecce, po bokach są podwyższone chodniki, a pod nimi nic. Od strony komory jej przekrój byłby więc otwarty.
#   zamkniecie   mur na granicy: portal w obrysie nawy, a pod chodnikami przyziemie z bramami technicznymi, przyczółkami arkad i podjazdem dla wozów obsługi
#   taras        posadzka za ścianą nawy, na wysokości jej chodnika; widać ją przez okna `rura-arkada`. Nie jest osobną częścią: gra dostaje ją w `tunel-tn-nawa`,
#                `-przy-rampie` i `-boczne` (dokłada `bezOkien` w tor21-lewa-gry.mjs), więc nie kosztuje rysunku
# Osie: x = 0 na styku (+x komora, −x nawa), y od osi kanału, h od osi toru (−3600).
import numpy as np
import tunel_tn as T
from narz_lewa import *

DNO = T.DNO
SZYNA_K, SZYNA_P = 512.0, 486.0                      # spód wielkiej klingi od kosmosu i od planety: między tymi bokami mur jest przecięty do posadzki
# Wierzch posadzek nawy od szyny do ściany (y, h), zmierzony na jej modelu; mur sięga 2–4 m wyżej i robi za krawężnik. Kosmos i planeta różnią się miejscem małej szyny.
KOSMOS = [(512, -646), (530, -638), (546, -610), (576, -595), (950, -595), (957, -560), (1001, -560), (1001, -345), (1254, -345), (1254, -350), (1396, -350), (1410, -360), (1434, -327), (1580, -350), (1760, -415), (1890, -418), (1926, -389), (1966, -389), (1996, -349), (2013, -349), (2013, -297), (2036, -289), (2056, -297), (2380, -297), (2380, -285), (2400, -278)]
PLANETA = [(486, -648), (498, -638), (513, -611), (534, -597), (600, -594), (950, -595), (957, -560), (1001, -560), (1001, -345), (1254, -345), (1254, -350), (1394, -350), (1424, -362), (1434, -342), (1460, -373), (1642, -319), (1650, -389), (1682, -362), (1700, -349), (1846, -349), (1846, -297), (1866, -288), (1886, -297), (2380, -297), (2380, -285), (2400, -278)]
LUK_Y, LUK_H0, LUK_H = 2400.0, -260.0, 740.0         # łuk portalu: ± bok, nasada i wierzch; w skrajni toru (1000, 700) zostaje 25 m


def _luk(n=40):
    t = np.linspace(0, math.pi, n + 1); return np.column_stack([LUK_Y * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / 3.4), LUK_H0 + (LUK_H - LUK_H0) * np.maximum(np.sin(t), 0) ** (2 / 3.4)])


def _brama(F, c, pol, dno, vs, rv, stan):
    """Brama techniczna w przyziemiu: łuk w porcelanie, w środku skrzydła, roleta albo oświetlone wejście. `stan` 0 — zamknięte skrzydła, 1 — otwarta, 2 — roleta."""
    q = brama_obrys(c - pol, c + pol, dno, vs, rv, 12); F.pas(np.concatenate([q[1:], q[:1]]), [(-36, 0, KOSC), (-36, 26, PORC), (-24, 34, PORC), (-9, 34, MOS), (-5, 28, GRA), (0, 22, GRA), (0, 3, GRA)], False, 26, True); F.plyta(q, 3, TECHN)
    if stan == 1:                                                            # podniesiona roleta, za nią jasny korytarz pod chodnikiem
        F.kostka(c - pol, c + pol, dno, vs - 26, 3, 4, w.soft); F.kostka(c - pol, c + pol, vs - 26, vs + rv * .6, 3, 16, TECHN_J, 3); [F.kostka(c - pol, c + pol, vs - 20 + i * 14, vs - 17 + i * 14, 16, 18, MOS) for i in range(3)]; reflektor(F.p((c, vs - 60), 40.0), F.w * .8 - F.v, 1400)
        [F.kostka(c + d - 3, c + d + 3, dno, vs - 26, 4, 9, KOSC, 1) for d in (-pol * .5, 0, pol * .5)]
    elif stan == 2:
        n = 9; dv = (vs + rv * .45 - dno) / n; [F.kostka(c - pol + 6, c + pol - 6, dno + 3 + i * dv, dno - 2 + (i + 1) * dv, 3, 11 if i % 2 else 9, TECHN_J if i % 3 else KOSC, 3) for i in range(n)]
    else:
        for s in (1, -1): a, b = sorted((c + s * 3, c + s * (pol - 4))); F.kostka(a, b, dno + 3, vs + rv * .3, 3, 14, KOSC, 5); [F.kostka(a + 10, b - 10, dno + 18 + i * 52, dno + 60 + i * 52, 14, 18, TECHN_J if i % 2 else PORC, 3) for i in range(int((vs - dno - 10) // 52))]; F.kostka(*sorted((c + s * .4, c + s * 3)), dno + 3, vs, 4, 13, MOS)
    F.kostka(c - 34, c + 34, vs + rv + 44, vs + rv + 52, 0, 14, BURSZTYN if stan != 1 else TURKUS_S, 2)
    for s in (1, -1):                                                        # pasy ostrzegawcze przy progu
        for i in range(3): u = c + s * (pol - 20 - i * 24); F.plyta(np.array([(u - 9, dno + 5), (u + 1, dno + 5), (u + 9, dno + 22), (u - 1, dno + 22)]), 18.4 if stan != 1 else 4.4, ZOLTY)


def _podjazd(s, x0=8.0, x1=292.0, y0=764.0, y1=998.0):
    """Podjazd dla wozów obsługi z posadzki komory na posadzkę nawy (92 m), z torem wózków i krawężnikami."""
    zg, zd = -596.0, DNO - 4.0; a, b = sorted((s * y0, s * y1)); P = lambda x: zg + (zd - zg) * (x - x0) / (x1 - x0)
    siec_ku([[(x, y, P(x)) for y in np.linspace(a, b, 2)] for x in (x0, x1)], KAMIEN_J, (0, 0, 1))
    for y, k in ((a, -1), (b, 1)): wielobok([(x0, y, zd - 8), (x1, y, zd), (x0, y, zg)], KOSC, (0, k, 0))
    for y, g, m in ((a + 7, 7, PORC), (b - 7, 7, PORC), (a + 17, 2.5, TURKUS), (b - 17, 2.5, TURKUS), (s * 900, 2.4, SAT), (s * 948, 2.4, SAT)):      # krawężniki, linie prowadzące i szyny wózków
        h = 6.0 if m == PORC else 1.0; siec_ku([[(x, y - g, P(x) + .3), (x, y - g, P(x) + h), (x, y + g, P(x) + h), (x, y + g, P(x) + .3)] for x in (x0, x1)], m, lambda q, y=y: np.stack([0 * q[:, 0], (q[:, 1] - y) * .4, 0 * q[:, 0] + 6], 1), kat=20)
    for x in np.arange(x0 + 20, x1 - 20, 29.0): siec_ku([[(q, y, P(q) + .5) for y in (s * 924 - 38, s * 924 + 38)] for q in (x - 3, x + 3)], TYT, (0, 0, 1))
    for i in range(3): x = 60 + i * 70; siec_ku([[(q + abs(v) * -26 * (1 if q == x else 1), s * 832 + v * 34, P(q - abs(v) * 26) + .7) for v in (-1, 0, 1)] for q in (x, x + 13)], FARBA_T, (0, 0, 1))      # strzałki w górę


def _przyziemie(F, s, P, dno, bramy, podzial, lampy):
    """Mur pod chodnikami po stronie `s`: przyczółek arkad, bramy, pilastry, krawężnik wzdłuż posadzek nawy i lampy."""
    u = lambda y: s * y; K2 = lambda a, b, *r: F.kostka(*sorted((u(a), u(b))), *r)
    # próg przy szynie: cokół, żaluzje i rząd lamp pod krawężnikiem
    K2(530, 996, DNO - 4, DNO + 14, 0, 14, KOSC, 4); [K2(c - 44, c + 44, DNO + 26, DNO + 66, 0, 5, TECHN_J, 2) or [K2(c - 38, c + 38, DNO + 31 + i * 8, DNO + 36 + i * 8, 5, 8, KOSC, 1) for i in range(4)] for c in (606, 706)]
    # przyczółek: stoi na nim pierwszy filar arkady
    K2(1001, 1254, DNO - 8, DNO + 34, 0, 58, KOSC, 7); K2(1003, 1252, DNO + 34, -366, 0, 46, PORC, 9); K2(1001, 1256, -366, -360, 0, 50, MOS); K2(1001, 1258, -360, -345, 0, 56, KOSC, 5); K2(1006, 1250, -345, -297, -18, 34, PORC, 6)      # cokół filara: na styku jest przecięty w połowie
    K2(1026, 1229, -462, -378, 46, 49, TYT, 3); K2(1030, 1225, DNO + 62, -478, 46, 50, KOSC, 5); K2(1034, 1221, -470, -466, 46, 52, MOS); F.napis('R01' if s > 0 else 'PORT', u(1127), -420, 54, MOS, 55)
    for y in (1016, 1239): K2(y - 3, y + 3, DNO + 40, -372, 46, 49, MOS)
    # lico muru w polach ok. 45 m: światło opraw zapisuje się w wierzchołkach, a na jednej wielkiej płycie plam przy lampach by nie było
    g = np.array(P, float); y = np.linspace(1258, 2392, 26); gora = np.min([np.interp(y + d, *g.T) for d in (-23, 0, 23)], 0) - 18; m = 6; S = np.array([[F.p((u(a), dno - 6 + (b - dno + 6) * j / m), 1.2) for j in range(m + 1)] for a, b in zip(y, gora)]); siec_ku(S, lambda i, j: PORC if (i // 3 + j // 2) % 3 else KOSC, F.w, kat=5)
    # bramy i pilastry
    for c, stan, pol, vs in bramy: _brama(F, u(c), pol, dno + 2, vs, 58, stan)
    for y in podzial: gora = np.interp(y, *np.array(P).T) - 16; K2(y - 15, y + 15, dno - 4, dno + 30, 0, 34, KOSC, 5); K2(y - 11, y + 11, dno + 30, gora, 0, 24, PORC, 6); K2(y - 14, y + 14, gora - 16, gora - 10, 0, 30, MOS)
    for a, b in zip(podzial, podzial[1:]): K2(a + 12, b - 12, dno - 4, dno + 18, 0, 12, KOSC, 4)
    # krawężnik: porcelanowa listwa tuż pod krawędzią chodników, pod nią mosiądz
    kr = np.array([(y, h) for y, h in P if y >= 1254], float); F.kreska([(u(y), h - 9) for y, h in kr], 16, 20, KOSC); F.kreska([(u(y), h - 20) for y, h in kr], 3, 13, MOS)
    for y, h, moc in lampy: kinkiet(F, u(y), h, moc, sz=12)


def _naroze(F, y, h, r):
    """Wentylator nawy w narożu nad łukiem: pierścień i wirnik."""
    F.krazek(y, h, [(r + 14, 0, KOSC), (r + 13, 14, PORC), (r - 4, 22, MOS), (r - 9, 16, GRA), (r - 10, 3, GLEBIA), (24, 3, MOS), (22, 14, MOS), (0, 20, MOS)], 24)
    for i in range(9):
        a = 2 * math.pi * i / 9; e, g = np.array((math.cos(a), math.sin(a))), np.array((-math.sin(a), math.cos(a))); c = np.array((y, h)); F._dodaj(F.p(np.array([c + e * 23 - g * 5, c + e * 23 + g * 8, c + e * (r - 13) + g * 30, c + e * (r - 13) - g * 12]), np.array([10.0, 5.0, 4.0, 13.0])), [(0, 1, 2, 3)], K(TECHN_J), 20)


def zamkniecie():
    """Mur na granicy nawy i komory. Otwór ma dokładnie jej przekrój: posadzki z obu stron szyny, a wyżej łuk przed ścianami galerii."""
    zew = np.array([(-2860, DNO - 10), (T.SC + 90, DNO - 10), (T.SC + 90, 870), (-2860, 870)], float); W = _luk(); k, p = (np.array(q, float) for q in (KOSMOS, PLANETA)); otw = np.concatenate([[(-SZYNA_P, DNO - 9), (SZYNA_K, DNO - 9)], k, W, (p * (-1, 1))[::-1]])
    for zn in (-1, 1):
        F = czolo(zn * 9.0, zn); F.plyta(zew, 0, KOSC, [otw])
        F.pas(W, [(-128, 0, KOSC), (-128, 16, PORC), (-104, 24, MOS), (-98, 20, GRA), (-92, 13, PORC), (-60, 13, PORC), (-56, 22, PORC), (-20, 30, MOS), (-15, 26, ZLOTO), (-4, 24, MOS), (0, 22, MOS), (0, -9, MOS)], False, 24, True)
        if zn > 0: _naroze(F, 2474, 610, 104)                                # od strony planety w tym miejscu jest już sklepienie
    G = czolo(9.0, 1); G.oscieze(otw, -18, 0, KOSC)
    for s in (1, -1):                                                        # słupy portalu od posadzki do nasady łuku i pas muru za nimi
        d = DNO if s > 0 else -634.0; K2 = lambda a, b, *r: G.kostka(*sorted((s * a, s * b)), *r); K2(2396, 2536, d - 6, d + 40, 0, 40, KOSC, 7); K2(2402, 2530, d + 40, -286, 0, 27, PORC, 8); K2(2394, 2538, -286, -278, 0, 34, MOS); K2(2390, 2542, -278, -254, 0, 38, KOSC, 6); K2(2462, 2468, d + 70, -350, 27, 30, MOS)
        kinkiet(G, s * 2465, -330, 3600, sz=12, dol=True)
    for j in range(4): h0, h1 = DNO + 20 + j * 196, DNO + 206 + j * 196; G.kostka(2552, 2676, h0, h1, 0, 7, (KOSC, TECHN_J, PORC, KOSC)[j], 4)
    zaluzja(G, 2614, DNO + 314, 46, 52, 6, 7, 9)
    _przyziemie(G, 1, KOSMOS, DNO, ((1450, 0, 100, -540), (1826, 1, 112, -548), (2200, 2, 100, -500)), (1272, 1636, 2014, 2384), ((1330, -500, 3400), (1572, -470, 3400), (1692, -500, 3400), (1962, -500, 3400), (2078, -440, 3400), (2322, -440, 3400)))
    _przyziemie(G, -1, PLANETA, -632.0, ((2004, 2, 88, -478), (2258, 1, 88, -478)), (1880, 2130, 2384), ((1330, -440, 2600), (1770, -430, 2600), (1908, -420, 3000), (2360, -420, 3000)))
    for s in (1, -1): _podjazd(s)
    for y0, y1, z in ((1262, 1394, -350), (2060, 2376, -297), (-1392, -1262, -350), (-1844, -1704, -349), (-2376, -1890, -297)): porecz([(4, y0), (4, y1)], z, 5.0, 24, SAT, False)
    for s in (1, -1): reflektor((-420, s * 1750, 420), (1, 0, -.55), 26000); reflektor((-700, s * 420, 560), (1, s * .3, -.3), 16000)      # światło nawy na murze od jej strony (jej lamp wypiek nie zna)
    return zbierz_bufor('styk nawy z komorą')


# ── Posadzka między nawą a rurą gracza ──
# bok brzegu od strony rury: wszędzie przy rampie, a węższy tam, gdzie rura schodzi już ku osi (km 38…43,5); `boczny` ma też posadzkę pod rampą, której boczne tunele nie mają
TARASY = {'szeroki': (3030.0, False), 'boczny': (3030.0, True), 'waski': (2846.0, False)}
TARAS_H = -304.0                                     # chodnik nawy ma −300; pod koniec odcinka rura podchodzi bliżej i taras chowa się pod nim
def taras(do, dno=False, x0=-POL, x1=POL):
    """Galeria techniczna za ścianą nawy od kosmosu, od jej chodnika (bok 2382) do boku `do`: kamień, tor wózków, lampy i barierka na brzegu."""
    z, xs, od, szeroki = TARAS_H, (x0, x1), 2374.0, do > 2900
    def plyty():
        profil_x([(od, z, KAMIEN), *([(2664, z, KAMIEN_J)] if szeroki else []), (do - 26, z, MOS), (do - 22, z, KOSC), (do, z, KOSC)], xs, (0, 0, 1), 10); pasek_x(xs, (do, z), (do, z - 90), KOSC, (0, 1, 0)); pasek_x(xs, (do + .5, z - 26), (do + .5, z - 34), CIEPLO_S, (0, 1, 0))
        for s in (1, -1):                                                    # dna wnęk okiennych nawy: w jej modelu ich nie ma i widać było pustkę pod arkadami
            for y0, y1, h in ((2396, 2462, -282), (2496, 2570, 370.5)): pole_z(x0, x1, s * y0, s * y1, h, KOSC)
        if dno: profil_x([(-1004.5, -555, KOSC), (-1004.5, -604, KAMIEN_C), (1004.5, -604, KOSC), (1004.5, -555, KOSC)], xs, do_osi(0), 10)      # pod wznoszącą się rampą między arkadami nie było posadzki
    plyty(); daleki = zbierz_bufor('taras z daleka'); plyty()
    for y in (2500, 2540): pole_z(x0, x1, y - 2, y + 2, z + .5, SAT)
    for x in np.arange(x0 + 29.5, x1, 59.125): pole_z(x - 4, x + 4, 2488, 2552, z + .2, TYT)
    for y in (2430, 2610): pole_z(x0, x1, y - 2.5, y + 2.5, z + .3, FARBA)
    for x in np.arange(x0 + 59.125, x1, 118.25): pole_z(x - 11, x + 11, do - 14, do - 9, z + .4, CIEPLO)
    for x in (-709.5, -236.5, 236.5, 709.5): kostka(x - 46, x + 46, 2400, 2424, z, z + 34, TECHN_J, 4); kostka(x - 40, x + 40, 2424, 2426, z + 22, z + 27, TURKUS_S)      # szafy pod ścianą nawy
    for x, dl in ((-560, 26), (90, 32), (132, 18)): szyny.wozek(x, 2520, z, dl)
    if szeroki:
        for x in np.arange(x0 + 118.25, x1, 236.5): R.toczenie((x, 2820, z), (0, 0, 1), [(0, 11, KOSC), (6, 6, PORC), (88, 5, MOS), (90, 16, PORC), (98, 13, CIEPLO), (99, 0, CIEPLO)], PORC, 6, 40)
        ramka_z(-430, -60, 2700, 2960, z + .3, 6, FARBA, 70); ramka_z(300, 670, 2700, 2960, z + .3, 6, FARBA, 70); [kostka(x, x + 90, 2740 + q, 2800 + q, z, z + 52, m, 4) for x, q, m in ((-390, 0, w.ochre), (-280, 20, TECHN_J), (-180, 60, KOSC), (360, 90, BRAZ), (520, 10, TECHN_J))]      # pola odkładcze z ładunkiem dla stoczni
    porecz([(x0, do - 6), (x1, do - 6)], z, 5.0, 24, SAT, False); return {'bryla': zbierz_bufor(f'taras nawy {do:.0f}'), 'poziom1': daleki}
