# PRZĘSŁO 972: GŁADKA MUSZLA PRZECHODZI W NAWĘ AKWEDUKTU. Do X = 430 biegnie muszla „Struny”: falowanie lameli zamiera, a wstęgi z
# chłodnych robią się ciepłe jak światło nawy. Dalej stoi kamienna brama w świetle całego tunelu: szeroki prześwit pasa głównego i
# dwa łuki pasów bocznych w trzech uskokach, w pachwinach znak Terra Novy, filary z wiązkami służek. Za nią, od X = 946, nawa.
# Skrajnia pasa głównego (|Y| ≤ 1000, Z ≤ 700) przechodzi przez środkowy prześwit, pasów bocznych (1250…1850, Z ≤ 300) przez łuki.
import math
import numpy as np
import warsztat as w
import siatki as R
from siatki import K, V3
from barwy import *
import struna_muszla as M
import struna_bryly as B
from struna_muszla import CIEPLA, DZIEN, KORONA, Z0

MARMUR = w.nowy_kolor('Struna • marmur bramy', (.645, .585, .485))        # kamień Akweduktu, te same wartości
KAMIEN = w.nowy_kolor('Struna • kamień bramy', (.445, .405, .338))
LUPEK = w.nowy_kolor('Struna • łupek bramy', (.092, .106, .124))
ZAR = w.nowy_kolor('Struna • żar bramy', (.95, .54, .20), .81)

XB, XK = 430.0, 946.0                                # lico bramy i jej koniec
Y_FIL, Y_LUK, Y_JAR = 1022.0, 1226.0, 2404.0         # filar między pasami, łuk boczny; między nimi a skrajniami zostaje miejsce na gzymsy
Z_IMP, DNO = 302.0, -700.0                           # nasada łuków nad skrajnią pasów bocznych (300)


def obrys_srodka(n=16):
    """Prześwit pasa głównego: pionowe filary i bardzo płaski łuk nad skrajnią."""
    u = np.linspace(Y_FIL, -Y_FIL, n + 1); return np.concatenate([[(-Y_FIL, DNO), (Y_FIL, DNO)], np.stack([u, 713 + 26 * (1 - (u / Y_FIL) ** 2)], 1)])


def nogi(b):
    """Ten sam otwór jako linia otwarta od posadzki do posadzki: opaski i żebra nie idą pod podłogą."""
    return np.concatenate([b[1:], b[:1]])


def lico():
    L = B.Lico((XB, 0, 0), (0, -1, 0), (0, 0, 1)); y = np.concatenate([[2799.0], 2794 * np.cos(np.linspace(.05, math.pi / 2, 22)) ** .62]); q, no = M.luk(y); q = q - no * 24
    zew = np.concatenate([[(-2790, DNO), (2790, DNO)], q, (q * (-1, 1))[::-1]]); sr = obrys_srodka(); boki = [B.brama_obrys(*sorted((s * Y_LUK, s * Y_JAR)), DNO, Z_IMP, 236, 30) for s in (-1, 1)]
    dal = lambda P, d: B.odsun(P, -d); wyc = [dal(sr, 26)] + [dal(b, 64) for b in boki]
    for P in wyc: P[:2, 1] = DNO - 1                                        # otwory sięgają pod posadzkę
    L.plyta(zew, 0, MARMUR, [np.clip(P, (-2789, DNO + .5), (2789, 5000)) for P in wyc])
    # uskoki łuków: opaska z mosiądzem, w każdym cofnięciu wstęga ciepłego światła
    for b in boki: L.pas(nogi(b), [(-84, 0, MARMUR), (-84, 16, MARMUR), (-64, 16, MOS), (-61, 16, GRA), (-61, -34, ZAR), (-54, -34, MARMUR), (-34, -34, MOS), (-31, -34, GRA), (-31, -72, ZAR), (-24, -72, KAMIEN), (0, -72, MOS), (0, -78, GRA)], False)
    L.pas(nogi(sr), [(-30, 0, MARMUR), (-30, 10, MARMUR), (-18, 10, MOS), (-16, 10, GRA), (-16, -24, ZAR), (-6, -24, MARMUR), (0, -24, MOS), (0, -30, GRA)], False)
    # tył bramy od strony nawy: bez niego spod sklepienia nawy widać pustkę między podniebieniami łuków
    wyc = [np.array(P) for P in (sr, *boki)]
    for P in wyc: P[:2, 1] = DNO + .5
    B.czolo(XK - .5, 1).plyta(zew, 0, KAMIEN, wyc)
    return L, sr, boki


def filary(L):
    """Lico filarów i przyczółków: cokół, wiązka służek ze szczelinami światła, głowica na wysokości nasad łuków, okna załogi."""
    for s in (-1, 1):
        k = lambda a, b: sorted((s * a, s * b))
        L.kostka(*k(1054, 1174), -640, -470, 0, 34, MARMUR, 6); L.kostka(*k(1058, 1170), -470, -452, 0, 24, KAMIEN, 4)
        for y, r in ((1070, 9), (1114, 13), (1158, 9)): L.kostka(*k(y - r, y + r), -452, 442 if r < 12 else 470, 0, 20 if r < 12 else 28, MARMUR, 5)
        for y in (1091, 1137): L.kostka(*k(y - 3, y + 3), -440, 422, 0, 3, ZAR)
        for z0, z1, h in ((-456, -444, 32), (Z_IMP - 16, Z_IMP, 33), (430, 452, 34)): L.kostka(*k(1048, 1180), z0, z1, 0, h, MOS if h == 33 else KAMIEN, 4)
        # przyczółek przy ścianie: trzy kondygnacje okien w kamiennych ramach
        for z0, z1 in ((-400, -270), (-236, -106), (-72, 58)): L.pole(*k(2508, 2664), z0, z1, 8, 6, None, KAMIEN, 46, 43)
        for z in (-436, -252, -88, 78): L.kostka(*k(2494, 2716 if z < 0 else 2690), z - 5, z + 5, 0, 12, KAMIEN, 3)
        L.kostka(*k(2494, 2700), -640, -520, 0, 30, MARMUR, 6)
        # pachwina: znak w podwójnym pierścieniu, ciosy ściany
        L.krazek(s * 1262, 566, [(118, 0, KAMIEN), (118, 14, KAMIEN), (104, 14, MOS), (100, 14, GRA), (100, 5, LUPEK), (0, 5, LUPEK)], 40); L.godlo(s * 1262, 566, 86, w.enamel, MOS, .8, 5)
        for a, b, c, d in ((1440, 1900, 596, 600), (1960, 2180, 505, 500)): L.kostka(*k(a, b), c, c + 6, 0, 9, KAMIEN, 2, True)
    for i, z in enumerate(range(-620, 440, 62)):
        for s in (-1, 1): L.kostka(*sorted((s * 1192, s * 1184)), z, z + 1.6, 0, .6, GRA)


def przejazd(L, sr, boki):
    """Wnętrze bramy od lica do nawy: podniebienia łuków z żebrami i światłem, ściany filarów z galeriami okien."""
    g0, g1 = -78.0, XB - XK; sr1 = sr; L.oscieze(sr1, -30, g1, KAMIEN)
    for b in boki:
        L.oscieze(b, g0, g1, KAMIEN)
        for a in (-190, -310, -430): L.obrecz(nogi(b), a - 13, a + 13, 16, MARMUR, ZAR, False)
        L.obrecz(nogi(b), g1, g1 + 22, 18, MARMUR, None, False)
    for a in (-150, -290, -430): L.obrecz(nogi(sr1), a - 13, a + 13, 8, MARMUR, ZAR, False)
    for s in (-1, 1):                                                        # ściana filara od strony pasa głównego i od łuku bocznego
        for y, n in ((s * Y_FIL, -s), (s * Y_LUK, s)):
            F = B.Lico((XB, y, 0), (1, 0, 0), (0, 0, 1), (0, n, 0))
            for z0, z1 in ((-430, -262), (-216, -48), (-2, 150)):
                for u in (170, 310, 450): F.pole(u - 42, u + 42, z0, z1, 6, 4, None, KAMIEN, 42, 42)
            for z in (-446, -239, -25, 172): F.kostka(80, 516, z - 5, z + 5, 0, 12, MARMUR, 3)
            F.kostka(80, 516, -250, -247, 0, 13, ZAR)


def kolnierz():
    """Koniec muszli: ceramiczna warga ze wstęgą, w której zbiegają się wszystkie lamele."""
    y = np.concatenate([[2799.99], 2794 * np.cos(np.linspace(.03, math.pi / 2, 26)) ** .62]); q, no = M.luk(np.maximum(y, 0)); pr = ((XB - 46, -4), (XB - 46, 52), (XB - 40, 58), (XB - 22, 58), (XB - 20, 50), (XB - 4, 50), (XB, 58), (XB + 4, 58), (XB + 4, -4))
    for s in (-1, 1): R.siec(np.array([[(x, s * (a + n_ * d), b + m_ * d) for x, d in pr] for (a, b), (n_, m_) in zip(q, no)]), lambda i, j: K((KOSC, PORC, PORC, GRA, CIEPLA, GRA, MOS, GRA)[j]), kat=30, odwroc=s > 0)


def przeslo():
    xs = np.concatenate([np.linspace(-946, 0, 9), np.linspace(0, XB, 6)[1:]]); od = 1 - R.wart((-300, XB), (0, 1), xs)
    M.podloga(); M.muszla(False, xs, od, M.przejscie_barw(DZIEN, CIEPLA, xs, -760, 300), CIEPLA, M.przejscie_barw(KORONA, CIEPLA, xs, -760, 300)); M.rama_ekranow(-946, 300); M.szyby_ekranow(-946, 300, pol=5); kolnierz()
    L, sr, boki = lico(); filary(L); przejazd(L, sr, boki); M.sciana(XB, XK); M.drobiazgi(xk=XB - 46)
    return [R.czesc('Struna · brama do nawy', 'tunel'), *M.ekrany('Ekran · tunel przed nawą', -946, 300)]
