# WIRAŻ · bryły: przęsła szyny obwodu (łuk nad planetą i zjazd do miasta A). Część jest prosta jak każde przęsło (X od −946 do 946, zero na osi
# szyny), a wzdłuż drogi gnie ją `wiraz.py` w Blenderze i shader w grze.
#
# Konstrukcja „Struny” dla łuku: siła odśrodkowa pcha w podłogę szyny, więc ciężar niesie kil pod nią, a z niego po obu stronach
# wyrastają żebra z harfą odciągów. Nad okrętem jest pusto: tam przez cały łuk wisi planeta. Po czubkach żeber biegnie ciągła linia światła.
#
#   odmiana(i, ile)   klucz dla i-tego z `ile` przęseł łuku; ODMIANY[klucz]() → część albo lista części
#       kil            iglica zwrotnicy (unosi się z szyną): sam smukły kil            wejscie0…3 / zejscie3…0   żebra coraz wyższe / coraz niższe
#       zebra          para żeber, harfy, kil                                          strzalki                  żebra + szewrony ostrego zakrętu
#       brama          co 9. przęsło: brama świetlna (żebra rozdwojone w oka, dławiki na liniach światła, stacja zasilania przy kilu)
#   slup()             podpora zjazdu do miasta A (trzon rozciągany w grze)            bramownica(ostatnia)      znaki przed zwrotnicą
#
# Skrajnia pasa: |Y| ≤ 1000, Z −450…+700. Odciągi kotwią się więc w belce POZA nią (|Y| = 1052), nie w krawędzi szyny. Nic nie schodzi
# niżej niż 1100 m pod oś: pierwsze przęsła za iglicą wiszą nad pasami od planety.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
import powrot_narz as N
from siatki import K, V3
from barwy import *

L = szyny.L
CO_ILE, FAZA = 9, 3                                  # brama świetlna: i % CO_ILE == FAZA
IGLICA, KIL_OD = 20, 8                               # przęsła iglicy; kil dopiero tam, gdzie iglica odeszła od szyny głównej
WEJSCIE = (.58, .70, .82, .92)                       # dokąd sięgają kolejne żebra na wejściu w łuk (ułamek pełnego żebra)
STYKI = (None, .64, .76, .87, 1.0)                   # gdzie linia światła przecina granice tych przęseł (None — kotew przy szynie)
ZEJSCIE_PRZED = 43                                   # tyle ostatnich przęseł schodzi się z pasem powrotnym: sama szyna
Y_KOTWI, Z_KOTWI = 1052.0, -486.0                    # belka kotwiąca harfy, tuż poza skrajnią
DNO = -1090.0


# ── Części ──
def szyna():
    szyny._glowna(szyny.CEWKI_ODKRYTE); szyny.okna_brzucha(); szyny.wozek(-512, 420, -502, 30); return R.czesc('Wiraż · szyna', 'przeslo', szyny=True)


ZE_YZ = ((120, -800), (620, -1010), (1120, -900), (1520, -610), (1790, -200), (1930, 260), (1960, 700), (1900, 1080))
ZE_X = (-160, -130, -70, 0, 90, 200, 320, 440)
ZE_CI = (880, 560, 430, 390, 350, 280, 180, 24)
ZE_GR = (120, 100, 92, 92, 82, 62, 38, 6)
T_JASNE = .28


def zebro_geom(n=400):
    C = np.stack([np.array(ZE_X, float), *np.array(ZE_YZ, float).T], 1); t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, len(ZE_CI)); return R.krzywa(C, n), R.wart(s, ZE_CI, t), R.wart(s, ZE_GR, t)


GEOM = zebro_geom()
def punkt(t, zn=1):
    """Punkt osi żebra w ułamku `t` jego długości (po parametrze krzywej), po stronie `zn`."""
    return np.array([np.interp(t, np.linspace(0, 1, 401), GEOM[0][:, i]) for i in range(3)]) * (1, zn, 1)


def zebro(zn, do=1.0, n=34, detal=True):
    """Jedno żebro: ostrze grzbietem do okrętu. `do` < 1 — żebro krótsze, zwężone do cienkiego czubka (wejście i zejście z łuku)."""
    C0, c0, g0 = GEOM; i = np.round(np.linspace(0, do, n + 1) * 400).astype(int); C, ci, gr = C0[i] * (1, zn, 1), c0[i].copy(), g0[i].copy()
    if do < 1: u = np.linspace(0, 1, n + 1); k = R.wart((0, .62, .9, 1), (1, 1, .5, 24 / c0[i[-1]]), u); ci *= k; gr *= R.wart((0, .62, 1), (1, 1, 6 / g0[i[-1]]), u)
    U, Nn = N.ostrze(C, ci, gr, (.10 / do, 1.1), (.25 / do, .8 / do), KOSC, mos_od=.12 / do, gora=(0, -zn, .4), jasne_od=T_JASNE / do, ciemny=K(RAMIE, 1.1))
    if detal: N.detal(C, ci, gr, U, Nn, (T_JASNE + .04) / do, min(.93, .88 / do), 3 + zn, grupy=(.22, .62) if do > .8 else (.4,), pieter=5)
    return C, ci, gr, U


def harfa(zn, C, ci, U, do=1.0, ile=9):
    """Odciągi od krawędzi natarcia żebra do belki kotwiącej poza skrajnią; belkę niosą trzy wysięgniki z brzucha szyny."""
    n = len(C) - 1; ks = [k for k in range(ile) if (.46 + .5 * k / (ile - 1)) <= do - .03]
    if not ks: return
    xs = [-240 - 560 * k / (ile - 1) for k in ks]; x0, x1 = min(xs) - 46, max(xs) + 46; y = zn * Y_KOTWI
    for k, x in zip(ks, xs):
        q = k / (ile - 1); i = min(n - 1, int((.46 + .5 * q) / do * n)); d = V3(x, y, Z_KOTWI + 9); g = C[i] - U[i] * ci[i] * .47; R.rura([d, g], 3.6, SAT, 5, (False, False)); N.kotew(d, g - d, 3.8)
    P = np.array(((-17, -11), (17, -11), (20, 3), (9, 11), (-9, 11), (-20, 3)), float) * (zn, 1) + (y, Z_KOTWI)
    R.wyciag(P if zn > 0 else P[::-1], [GLEBIA, K(RAMIE, 1.1), MOS, K(NITKA), MOS, K(RAMIE, 1.1)] if zn > 0 else [K(RAMIE, 1.1), MOS, K(NITKA), MOS, K(RAMIE, 1.1), GLEBIA], x0, x1, konce=RAMIE)
    yb, zb = (492, -650) if zn > 0 else (-436, -618)                         # nasada wysięgnika w obuchu albo w ostrzu klingi, poniżej skrajni
    for x in np.linspace(x0 + 30, x1 - 30, 3 if x1 - x0 > 300 else 2): N.listwa([V3(x + 26, yb, zb), V3(x + 8, zn * 800, Z_KOTWI - 44), V3(x, y - zn * 6, Z_KOTWI - 4)], (70, 44, 34), (30, 22, 16), RAMIE, MOS, n=8)


CHLODNA = w.nowy_kolor('Wiraż • nitka chłodna', (.16, .74, 1.0), .81)      # lewa krawędź łuku turkusowa, prawa bursztynowa: w zakręcie widać, jak obraca się cała konstrukcja


def linia(zn, P):
    """Linia światła po czubkach: lina nośna i nitka przez punkty P (x, y, z); końce na X = ±946 bez denek."""
    P = np.asarray(P, float) * (1, zn, 1)
    for dz, r, m in ((0, 7.0, GRA), (6, 5.0, CHLODNA if zn > 0 else NITKA)): N.lina(P[:, 0], P[:, 1], P[:, 2] - 14 + dz, r, m)


def siodlo(p, zn=1):
    """Wrzeciono na czubku żebra: tu linia światła opiera się na konstrukcji."""
    R.toczenie(np.asarray(p, float) * (1, zn, 1) + V3(-70, 0, -11), (1, 0, 0), [(0, 0, PORC), (0, 8, PORC), (24, 14, PORC), (50, 17, PORC), (62, 18, GRA), (64, 16, LAMPKA), (70, 16, GRA), (72, 18, PORC), (96, 16, PORC), (140, 8, PORC), (140, 0, PORC)], PORC, 12, 30)


def kil(dno=DNO, jarzma=True, m_linia=NITKA):
    """Ciągła belka pod szyną: niesie ciężar łuku. Boki z arkuszy, w spodzie rowek światła, co ćwierć przęsła jarzmo do brzucha klingi."""
    g = -930.0; P = np.array(((-150, g - .47 * (g - dno)), (-60, dno), (-14, dno), (-12, dno + 7), (12, dno + 7), (14, dno), (60, dno), (150, g - .47 * (g - dno)), (70, g), (-70, g)), float)
    R.wyciag(P, [R.panele(GLEBIA, 8, .2, 2.0, CIEMNY, 31), GRA, GRA, K(m_linia), GRA, GRA, R.panele(GLEBIA, 8, .2, 2.0, CIEMNY, 32), R.panele(TYT, 8, .08, 2.0, CIEMNY, 33), GRA, R.panele(TYT, 8, .08, 2.0, CIEMNY, 34)], -946, 946)
    if not jarzma: return
    for x in (-700, -230, 240, 710):
        R.pudlo(x, 30, g - 8, 96, 250, 250, GLEBIA, 14); R.pudlo(x, 30, g + 60, 104, 262, 10, MOS, 2)
        for zn in (-1, 1): R.pudlo(x, 30 + zn * 126.5, g + 20, 60, 1.2, 28, LAMPKA, 0)
    los = np.random.default_rng(21); xs = np.linspace(-940, 940, 120)       # okna warsztatów w bokach kila
    for zn in (-1, 1): R.okna(np.stack([xs if zn > 0 else xs[::-1], np.full(120, zn * 112.0), np.full(120, g - 34.0)], 1), (0, zn * .46, .89), los, 2.6, .5, .5, .4)


BEZ, CZUBEK = 'bez', 'czubek'


def para(do=1.0, linia_od=None, linia_do=None, siodla=True):
    """Para żeber z harfami i linią światła. `linia_od`, `linia_do` — w którym miejscu pełnego żebra linia przecina początek i koniec przęsła
    (None na początku — zaczyna się w kotwie przy szynie; None na końcu — kończy się w kotwie; CZUBEK — zaczyna się albo kończy na czubku tego
    żebra; oba BEZ — linii nie ma: ukośny odcinek blisko kamery rozmazywał się w biegu w szeroką wstęgę)."""
    for zn in (1, -1):
        C, ci, gr, U = zebro(zn, do); harfa(zn, C, ci, U, do); cz = punkt(do)
        if linia_od == BEZ or CZUBEK in (linia_od, linia_do):
            if linia_od != BEZ:
                q = punkt(linia_do if linia_od == CZUBEK else linia_od); P = [(cz[0], cz[1], cz[2]), (946, q[1], q[2])] if linia_od == CZUBEK else [(-946, q[1], q[2]), (cz[0], cz[1], cz[2])]; linia(zn, P)
            if siodla: siodlo(cz, zn)
            continue
        a = punkt(linia_od) if linia_od is not None else None; b = punkt(linia_do) if linia_do is not None else None
        if do == 1 and linia_od == 1 and linia_do == 1: linia(zn, [(x, cz[1], cz[2]) for x in np.linspace(-946, 946, 5)])
        else:
            kot = lambda x: V3(x, Y_KOTWI - 40, Z_KOTWI - 10); P = [(-946, a[1], a[2]) if a is not None else kot(cz[0] - 560), (cz[0], cz[1], cz[2]), (946, b[1], b[2]) if b is not None else kot(cz[0] + 560)]
            linia(zn, R.krzywa(np.array([np.asarray(q, float) for q in P]), 16))
            for q, jest in ((P[0], a is None), (P[-1], b is None)):
                if jest: q = np.asarray(q) * (1, zn, 1); R.pudlo(q[0], q[1], q[2] - 34, 60, 44, 40, GLEBIA, 8); N.kula_swiatla(q + V3(0, 0, 14), 5); N.listwa([V3(q[0], zn * (480 if zn > 0 else 430), -640), q + V3(0, 0, -24)], (60, 40), (26, 18), RAMIE, MOS)
        if siodla: siodlo(cz, zn)


def zebra():
    para(1.0, 1, 1); kil(); return R.czesc('Wiraż · żebra', 'przeslo')


def rampa(k, w_gore=True):
    """Żebra `k`-tego stopnia wejścia w łuk (0 — najniższe); `w_gore=False` — to samo na zejściu, linia światła opada."""
    a, b = (CZUBEK, STYKI[k + 1]) if k == 3 else (BEZ, BEZ); para(WEJSCIE[k], a if w_gore else b, b if w_gore else a); kil()
    return R.czesc(f'Wiraż · żebra {"wejścia" if w_gore else "zejścia"} {k + 1}', 'przeslo')


def kil_iglicy():
    """Iglica zwrotnicy: smukły kil, który unosi się razem z szyną; bez żeber."""
    kil(-985.0, jarzma=False, m_linia=LAMPKA)
    for x in (-473, 473): R.pudlo(x, 30, -940, 70, 200, 200, GLEBIA, 12); R.pudlo(x, 30, -876, 78, 210, 8, MOS, 2)
    return R.czesc('Wiraż · kil iglicy', 'przeslo')


# ── Brama świetlna: przęsło wyróżnione ──
T_ROZ = .50
def oko(zn, n=30):
    """Żebro rozdwojone powyżej szyny w dwa ostrza; schodzą się w czubku, a po wewnętrznych krawędziach biegną wstęgi światła."""
    C0, c0, g0 = GEOM; i0 = round((T_ROZ - .015) * 400); i = np.round(np.linspace(0, T_ROZ, 20) * 400).astype(int)
    C, ci, gr = C0[i] * (1, zn, 1), c0[i].copy(), g0[i].copy(); ci[-1] *= .3
    N.ostrze(C, ci, gr, (.2, 1.1), None, KOSC, mos_od=.24, gora=(0, -zn, .4), jasne_od=T_JASNE / T_ROZ, ciemny=K(RAMIE, 1.1))
    Pk = np.concatenate([C0[i0::25], [C0[-1] + V3(40, -70, 170)]]); sk = np.linspace(0, 1, len(Pk)); u = np.linspace(0, 1, n + 1); C1 = R.krzywa(Pk, n) * (1, zn, 1)      # oko zamyka się w cienkim szpicu 170 m nad linią światła
    c1 = R.wart(sk, np.concatenate([c0[i0::25][:-1], [c0[-45], 18]]), u); g1 = R.wart(sk, np.concatenate([g0[i0::25][:-1], [g0[-60], 6]]), u)
    ic = int(np.argmin(np.abs(C1[:, 2] - (C0[-1][2] - 14)))); uc = u[ic]; odch = 200 * np.sin(np.clip(u / uc * .5, 0, .5) * math.pi) ** .9 * np.where(u > uc, np.cos(np.clip((u - uc) / (1 - uc), 0, 1) * math.pi / 2) ** .8, 1)
    odch = np.maximum(odch, c1[0] * .25 * (1 - u / .12)); k = np.clip(u / .2, 0, 1); wyn = []
    for s in (-1, 1):
        Cs = C1.copy(); Cs[:, 0] += s * odch; c2 = np.maximum(18, c1[0] * .5 * (1 - k) + c1 * .46 * k); g2 = g1 * (1 + .18 * k)
        U, Nn = N.ostrze(Cs, c2, g2, (.03, 1.1), (.08, .86), KOSC, odbij=-s, gora=(0, -zn, .4)); N.detal(Cs, c2 * -s, g2, U, Nn, .08, .72, 4 + s + zn, grupy=(.30, .78), pieter=4, winda=s > 0)
        # wstęga światła po wewnętrznej krawędzi ostrza (od strony oka): dwie strony, bo widać ją z obu kierunków
        q = Cs[2:-1] - U[2:-1] * (s * c2[2:-1, None] * .5 + s * 1.2); d = Nn[2:-1] * np.maximum(2.2, g2[2:-1, None] * .10); P = np.stack([q - d, q + d], 1); R.siec(P, K(LAMPKA), kat=5); R.siec(P, K(LAMPKA), kat=5, odwroc=True)
        wyn.append(Cs)
    return C1, odch, ic


def dlawik(p, r=1.0):
    R.toczenie(np.asarray(p, float) + V3(-130 * r, 0, 0), (1, 0, 0), [(0, 9, GRA), (12, 17, MOS), (16, 18, PORC), (56, 32, PORC), (80, 36, MOS), (83, 36, GRA), (85, 30, LAMPKA), (99, 30, GRA), (101, 38, PORC), (122, 39, GRA), (124, 33, LAMPKA), (138, 33, GRA),
                                                           (140, 39, PORC), (161, 38, GRA), (163, 30, LAMPKA), (177, 30, GRA), (179, 36, MOS), (182, 36, PORC), (206, 32, PORC), (246, 18, MOS), (250, 17, GRA), (262, 9, GRA)], PORC, 18, 28)


def brama():
    for zn in (1, -1):
        C1, odch, ic = oko(zn); cz = punkt(1.0); p = V3(C1[ic][0], zn * cz[1], cz[2] - 14); linia(zn, [(x, cz[1], cz[2]) for x in np.linspace(-946, 946, 5)])
        dlawik(p)
        for s in (-1, 1):
            a, b = p + V3(s * 40, 0, 0), V3(C1[ic][0] + s * (odch[ic] + 6), p[1], p[2])
            for d in (-16, 16): R.rura([a + V3(0, 0, d), (a + b) / 2 + V3(0, 0, d * .7), b + V3(0, 0, d * .5)], 4.6, SAT, 6)
        for q in (.32, .48):                                                 # przeszklone pokłady między ostrzami
            k = int(q * ic / .8); a = odch[k] - 5; yy, zz = C1[k][1], C1[k][2]; h = 10.0
            R.pudlo(C1[k][0], yy, zz - h / 2 - 3, a * 2, 40, 3, PORC, 0); R.pudlo(C1[k][0], yy, zz - h / 2, a * 2, 32, h, w.glazing, 0); R.pudlo(C1[k][0], yy, zz + h / 2, a * 2, 42, 4, PORC, 2); R.pudlo(C1[k][0], yy - zn * 21.4, zz + h / 2 + 1, a * 1.96, 1.8, 1.6, w.strip, 0)
        R.toczenie(C1[-1] + V3(0, 0, -8), (.1, 0, 1), [(0, 8, GRA), (24, 6.5, MOS), (27, 5, LAMPKA), (42, 4, GRA), (44, 2, GRA), (120, .7, GRA)], GRA, 8)
        C, ci, gr, U = GEOM[0][::12] * (1, zn, 1), GEOM[1][::12], GEOM[2][::12], None; T, U, _ = R.osie(C); harfa(zn, C, ci * .5, U + 0 * T, 1.0, 7)
    kil()
    for zn in (1, -1):                                                       # stacja zasilania przy kilu: dwie gondole z pierścieniami światła, powyżej dna łuku
        R.toczenie((-250, zn * 215, -1010), (1, 0, 0), [(0, 0, PORC), (0, 8, PORC), (50, 40, PORC), (150, 52, KOSC), (154, 54, GRA), (156, 50, w.glazing), (344, 50, GRA), (346, 54, LAMPKA), (352, 54, GRA), (354, 52, KOSC), (450, 40, MOS), (454, 38, PORC), (500, 8, PORC), (500, 0, PORC)], PORC, 16, 28)
        for x in (-150, 0, 150): R.pudlo(x, zn * 150, -1016, 40, 70, 14, RAMIE, 4)
    return R.czesc('Wiraż · brama świetlna', 'wyroznione')


# ── Strzałki ostrego zakrętu: po zewnętrznej łuku (+Y), na jego początku ──
def szewrony():
    """Trzy szewrony w prawo na wysięgniku z zewnętrznego żebra; lico do nadlatującego, tło ażurowe (planeta i niebo zostają widoczne)."""
    a = punkt(.80); x = a[0] + 150; y0, z0, h = 2050.0, a[2] - 40, 330.0
    for k in range(3): N.szewron(x, y0 + 210 + k * 250, z0, h, N.SYGNAL, 12, N.TLO)
    for dz in (-h / 2 - 16, h / 2 + 16): R.rura([V3(x + 20, a[1] - 20, z0 + dz * .8), V3(x + 20, y0 + 830, z0 + dz)], 7, RAMIE, 6); R.pudlo(x + 20, y0 + 450, z0 + dz - 2, 3, 760, 4, LAMPKA, 0)
    for k in range(4): R.rura([V3(x + 20, y0 + 80 + k * 250, z0 - h / 2 - 16), V3(x + 20, y0 + 80 + k * 250, z0 + h / 2 + 16)], 5, RAMIE, 5)
    R.rura([V3(a[0], a[1], a[2] + 330), V3(x + 20, y0 + 830, z0 + h / 2 + 16)], 3.4, SAT, 5); R.rura([V3(a[0] - 40, a[1] - 30, a[2] - 380), V3(x + 20, y0 + 830, z0 - h / 2 - 16)], 3.4, SAT, 5)
    return R.czesc('Wiraż · szewrony zakrętu', 'przeslo')


def strzalki():
    return [zebra(), szewrony()]


# ── Słup zjazdu do miasta A ──
SLUP_WYS, SLUP_OS = 1000.0, 1735.0                   # wysokość części i oś szyny głównej nad stopą (góra słupa leży 735 m pod osią)
SLUP_TRZON = (60.0, 740.0)                           # między tymi wysokościami przekrój jest stały: gra rozciąga trzon od 150 do 3000 m
def slup():
    """Podpora zjazdu: stopa (Z 0…60) stoi na wrędze, trzon o stałym przekroju i samych pionowych liniach, głowica (od 740) rozchyla się w
    siodło, które obejmuje brzuch szyny głównej. Układ: X wzdłuż szyny, Y = 0 na jej osi, Z od stopy; oś szyny na Z = 1735."""
    a, b, f = 95.0, 52.0, 15.0; O = np.array(((-a, -b + f), (-a + f, -b), (a - f, -b), (a, -b + f), (a, -4), (a - 7, -4), (a - 7, 4), (a, 4), (a, b - f), (a - f, b), (-a + f, b), (-a, b - f), (-a, 4), (-a + 7, 4), (-a + 7, -4), (-a, -4)), float)
    M = [KOSC, K(PORC, .97), KOSC, K(PORC, .9), GRA, K(NITKA), GRA, K(PORC, .9), KOSC, K(PORC, .97), KOSC, K(PORC, .9), GRA, K(NITKA), GRA, K(PORC, .9)]
    def pietra(lista, barwy=None):
        """Poziomy (z, skala x, skala y, przesunięcie y) → powłoka."""
        P = np.array([[(x * sx, y * sy + dy, z) for x, y in O] for z, sx, sy, dy in lista]); R.siec(P, lambda i, j: K((barwy or M)[j]), zv=True, kat=24, odwroc=not N._na_zewnatrz(P)); return P
    P = pietra([(0, 2.0, 2.3, 0), (22, 2.0, 2.3, 0), (30, 1.75, 1.9, 0), (38, 1.3, 1.35, 0), (52, 1.08, 1.1, 0), (60, 1, 1, 0)], [GLEBIA if k % 2 == 0 else RAMIE for k in range(16)]); R.zaslepka(P[0][::-1], GLEBIA)
    R.pudlo(0, 0, 22, a * 4.2, b * 4.9, 6, MOS, 2); [N.kula_swiatla(V3(sx * a * 1.8, sy * b * 2.0, 30), 3.2) for sx in (-1, 1) for sy in (-1, 1)]
    pietra([(60, 1, 1, 0), (740, 1, 1, 0)])
    los = np.random.default_rng(4)                                           # głowica: kołnierz, szyja z oknami załogi, siodło
    pietra([(740, 1, 1, 0), (752, 1.12, 1.2, 0), (764, 1.12, 1.2, 0), (772, 1, 1.04, 4), (820, 1.2, 1.5, 34), (880, 1.75, 3.0, 96), (930, 2.25, 4.4, 150), (962, 2.4, 4.9, 160)], [MOS, PORC, MOS, KOSC, GRA, K(NITKA), GRA, KOSC, MOS, PORC, MOS, KOSC, GRA, K(NITKA), GRA, KOSC])
    for zz, sx, sy, dy in ((800, 1.12, 1.33, 22), (812, 1.17, 1.44, 29), (850, 1.47, 2.2, 64), (862, 1.58, 2.5, 76)):
        for zn in (-1, 1): xs = np.linspace(-(a - f) * sx, (a - f) * sx, int((a - f) * sx * 2 / 4.5)); R.okna(np.stack([xs if zn < 0 else xs[::-1], np.full(len(xs), dy + zn * (b * sy + .6)), np.full(len(xs), zz)], 1), (0, 0, 1), los, 2.2, .7, .8, .3, OKNO)
    ys = np.linspace(-215, 520, 22); zb = np.array([szyny.brzeg('glowna', y)[0] for y in ys]) + SLUP_OS; d = 46 + 70 * np.clip((150 - ys) / 300, 0, 1)
    Pr = np.concatenate([np.stack([ys, zb - d], 1), [(ys[-1] + 22, zb[-1] - 20), (ys[-1] + 14, zb[-1] + 22)], np.stack([ys, zb + 12], 1)[::-1], [(ys[0] - 14, zb[0] + 20), (ys[0] - 24, zb[0] - 30)]])
    R.wyciag(Pr, [R.panele(PORC, 4, .05, 2.0, CIEMNY, 5) if k % 2 == 0 else R.panele(KOSC, 4, .05, 2.0, CIEMNY, 6) for k in range(21)] + [MOS, MOS, MOS] + [GRA] * 21 + [MOS, MOS, MOS], -230, 230, konce=PORC)
    for yy, zz in ((ys[0] - 24.6, zb[0] - 6), (ys[-1] + 22.6, zb[-1])): R.pudlo(0, yy, zz - 3, 400, 1.2, 6, LAMPKA, 0)
    for x in (-150, 0, 150): R.pudlo(x, 165, 962 - 170, 16, 330, 170, GLEBIA, 6)   # żebra pod siodłem
    return R.czesc('Wiraż · słup zjazdu', 'przeslo')


# ── Bramownica: znaki przed zwrotnicą ──
def noga(zn, gora, x=0.0):
    """Noga bramownicy: ostrze od brzucha szyny dołem pod skrajnią, potem pionowo w prześwicie między pasem głównym a bocznym."""
    yb = 300 if zn > 0 else -280; zb, _ = szyny.brzeg('glowna', yb); P = np.array(((x, yb, zb + 14), (x, zn * 760, -905), (x, zn * 1110, -700), (x, zn * 1152, -330), (x, zn * 1152, 300), (x, zn * 1152, 1100), (x, zn * 1152, gora)), float) * (1, 1, 1)
    n = 40; t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, len(P)); C = R.krzywa(P, n); ci = R.wart(s, (420, 300, 250, 230, 220, 200, 120), t); gr = R.wart(s, (100, 90, 96, 104, 100, 84, 40), t)
    U, Nn = N.ostrze(C, ci, gr, (.2, 1.1), (.4, .9), KOSC, mos_od=.08, gora=(0, -zn, .3), jasne_od=.3, ciemny=K(RAMIE, 1.1)); N.detal(C, ci, gr, U, Nn, .36, .93, 6 + zn, grupy=(.12, .45, .78), pieter=5)
    N.kula_swiatla(V3(x, zn * 1152, gora + 4), 9)


def tablica(x, y0, y1, z0, z1, m=None):
    """Ciemne tło jednego wiersza znaku z mosiężną ramą i wstęgami światła; zwrócone do nadlatującego."""
    N.plaski(x, [(y0, z0), (y1, z0), (y1, z1), (y0, z1)], m or N.TLO, 14, GLEBIA)
    for a, b in ((z0 - 6, z0), (z1, z1 + 6)): N.plaski(x - 2, [(y0 - 6, a), (y1 + 6, a), (y1 + 6, b), (y0 - 6, b)], MOS, 18, GRA)


def bramownica(ostatnia=False):
    """Rama nad pasem głównym (prześwit |Y| ≤ 1060, Z −450…+760). Lewa połowa: PALMA NOVA i strzałka prosto, prawa: OBWOD i strzałka w prawo
    i w górę. Litery 190–210 m: z 20 km mają ponad 11 pikseli wysokości. `ostatnia` — tuż przed zwrotnicą: większe strzałki i wyższa rama."""
    gora = 2040.0 if ostatnia else 1880.0; xl = -34.0; H = 190.0; dl = 580.0 if ostatnia else 430.0; zs = 1345 + dl / 2
    for zn in (1, -1): noga(zn, gora)
    for z, c, g in ((800, 70, 44), (gora - 40, 56, 34)):                       # rygle: dolny tuż nad skrajnią, górny po czubkach
        N.listwa([V3(0, -1152, z), V3(0, 1152, z)], c, g, PORC, MOS); N.plaski(xl - 2, [(-1100, z - 3), (1100, z - 3), (1100, z + 3), (-1100, z + 3)], K(NITKA))
    N.listwa([V3(0, 0, 800), V3(0, 0, gora - 40)], 44, 26, RAMIE, MOS)        # słupek między połowami
    for zn in (1, -1):
        for yy in (zn * 330, zn * 890): R.rura([V3(8, yy, 800), V3(8, yy, gora - 40)], 5, RAMIE, 6)
        for a, b in ((zn * 30, zn * 1120),): R.rura([V3(14, a, 822), V3(14, b, gora - 60)], 3.4, SAT, 5); R.rura([V3(14, b, 822), V3(14, a, gora - 60)], 3.4, SAT, 5)
    yl, yp = 610.0, -610.0                                                    # lewa strona kadru to +Y
    tablica(xl, yl - 480, yl + 480, 835, 1045); tablica(xl, yl - 480, yl + 480, 1075, 1285)
    N.litery('PALMA', xl - 1, yl, 1180, H, N.SYGNAL_B, 1.5); N.litery('NOVA', xl - 1, yl, 940, H, N.SYGNAL_B, 1.5); N.strzalka(xl, yl, zs, dl, 0, N.SYGNAL_B, 12)
    tablica(xl, yp - 500, yp + 500, 915, 1235); N.litery('OBWOD', xl - 1, yp, 1040, 210.0, N.SYGNAL, 1.5); ya = yp - .9 * 210      # znaki z brył nie mają „Ó”: kreska osobno
    N.plaski(xl - 1, [(ya - 8, 1160), (ya + 24, 1160), (ya - 14, 1219), (ya - 50, 1219)], N.SYGNAL, 14); N.strzalka(xl, yp, zs, dl * 1.12, 45, N.SYGNAL, 12)
    if ostatnia:                                                             # szewrony pod napisem obwodu: ostatnie ostrzeżenie o ostrym zakręcie
        for k in range(4): N.szewron(xl, yp + 330 - k * 220, 870, 100, N.SYGNAL, 10)
    return R.czesc('Obwód · bramownica ' + ('ostatnia' if ostatnia else 'zapowiedź'), 'wyroznione')


# ── Umowa z eksportem ──
#: Bramownice nad pasem głównym: przęsło → rodzaj. Zwrotnica stoi na 800, trzy zapowiedzi od 90 km, ostatnia 15 km przed nią.
BRAMOWNICE = {752: 'zapowiedz', 766: 'zapowiedz', 780: 'zapowiedz', 792: 'ostatnia'}


def odmiana(i, ile):
    """Klucz konstrukcji `i`-tego z `ile` przęseł łuku (szyna stoi na każdym). None — sama szyna: początek iglicy i zejście się z pasem powrotnym."""
    k = ile - ZEJSCIE_PRZED - 1 - i                                           # 0 — ostatnie przęsło z żebrami
    if i < KIL_OD or k < 0: return None
    if i < IGLICA: return 'kil'
    if i < IGLICA + 4: return f'wejscie{i - IGLICA}'
    if k < 4: return f'zejscie{k}'
    if i < IGLICA + 10: return 'strzalki'
    return 'brama' if i % CO_ILE == FAZA else 'zebra'


ODMIANY = {'zebra': zebra, 'brama': brama, 'kil': kil_iglicy, 'strzalki': strzalki, **{f'wejscie{k}': (lambda k=k: rampa(k)) for k in range(4)}, **{f'zejscie{k}': (lambda k=k: rampa(k, False)) for k in range(4)}}
