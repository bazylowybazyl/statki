# CZOŁO „BRAMA” · wielki łuk: siedem uskoków kamiennego ościeża od spodu filarów po klucz, wewnątrz nich blok portali, wylot kanału i rozeta.
# Uskok ma zawsze ten sam układ: ciemny powrót z linią światła przy ścianie, wałek z mosiężną opaską na krawędzi, dwa marmurowe żebra, między
# nimi pas pięter za szkłem. Łuk stoi 2,3 km przed miastem, więc Słońce zza pleców gracza bije w lica uskoków, a powroty zostają w cieniu.
import math
import numpy as np
from czolo_brama_bryly import *
from czolo_brama_wymiary import *
from czolo_brama_wieze import sciana_wiezy

POZIOMY = (-5250.0, GZ0, GZ1, -1300.0, -250.0, 850.0)       # przewiązki na nogach łuku: te same wysokości co gzymsy ścian bocznych
USKOKI = ('okna', 'walek', 'cien', 'ekran', 'walek', 'okna', 'cien')      # co wypełnia lico kolejnych uskoków
KAT_EKRANU = 9.0                                     # łukowy pas haseł zaczyna się 9° nad nasadą


def _profil():
    """Przekrój ościeża od podniebienia ku zewnętrzu: [(promień, x, barwa, numer uskoku, rola), …]."""
    p = []; x0 = -30.0
    for j, x1 in enumerate(LICA):
        r0, r1 = PROMIENIE[j], PROMIENIE[j + 1];  a, b = pas_uskoku(j); jasny, drugi = ((PORC, KOSC) if j % 2 == 0 else (MARMUR, MARMUR2))
        rodz = USKOKI[j]; sr, pr = (a + b) / 2, (b - a) / 2
        if rodz == 'walek': pole_ = [(a - 4, x1, GRA), (a, x1 + 26, GRA), (sr - pr * .92, x1 + 24, (jasny, drugi))] + [(sr - pr * .92 * math.cos(t), x1 + 24 - pr * 1.05 * math.sin(t), (jasny, drugi)) for t in np.linspace(0, math.pi, 7)[1:-1]] + [(sr + pr * .92, x1 + 24, GRA), (b, x1 + 26, GRA)]      # gruby wałek: spokojny kamień z półcieniem między pasami okien
        else: pole_ = [(a - 4, x1, jasny), (a, x1 + 40, rodz), (b, x1 + 40, jasny)]
        p += [(r0, x0, GRA), (r0, x0 - 16, ZAR), (r0, x0 - 50, KAMIEN if j else MARMUR), (r0, x1 + 118, MOS), (r0, x1 + 104, TRAWERTYN), (r0 + 5, x1 + 100, TRAWERTYN), (r0 + 5, x1 + 62, (jasny, drugi)),
              (r0 + 2, x1 + 40, (jasny, drugi)), (r0 + 10, x1 + 13, (jasny, drugi)), (r0 + 28, x1, (jasny, drugi)), *pole_, (b + 4, x1, (drugi, jasny)), (r1 - 26, x1, GRA), (r1 - 22, x1 + 16, PRAD if j == EKRAN_LUKU + 1 else GRA), (r1 - 10, x1 + 16, GRA)]
        x0 = x1 + 16
    return [*p, (PROMIENIE[-1] + 3, x0, GRA)]


PROFIL = _profil()


def _korowod(pr, n=48, zd=Z_STOP, ku=(-1, 0, 0), kat=22, od=0, do=None):
    """Profil [(promień, x, barwa), …] wzdłuż linii bramy (prawa noga, łuk, lewa noga)."""
    a = np.linspace(0, math.pi, n + 1); P = []
    for zn, z in ((1, zd),): P.append([(x, r, z) for r, x, _ in pr])
    P += [[(x, r * math.cos(t), ZS + r * math.sin(t)) for r, x, _ in pr] for t in a]; P.append([(x, -r, zd) for r, x, _ in pr]); m = len(P) - 1
    def b(i, j):
        q = pr[j][2]
        if isinstance(q, tuple): q = q[i % 2]
        if q == 'okna': return SZKLO
        if q == 'cien': return GLEBIA
        if q == 'ekran': return SZKLO if i in (0, m - 1) else GRA
        return q
    siec_ku(P, b, ku, kat=kat)


def oscieze():
    L = licznik('łuk'); _korowod(PROFIL); L('uskoki')
    for j, x in enumerate(LICA):                                             # stropy pięter w pasach okien: na nogach co 130 m, na łuku promieniście
        r0, r1 = pas_uskoku(j); F = przod(x + 40); n = int((ZS - Z_STOP) // 130)
        if USKOKI[j] == 'walek': continue
        for s in (-1, 1):
            for i in range(1, n): z = Z_STOP + i * 130; F.polka(*sorted((s * r0, s * r1)), z - 8, z + 8, 0, 26, KOSC if USKOKI[j] == 'cien' else KAMIEN)
        if j == EKRAN_LUKU: continue
        for i in range(1, 60):
            t = math.pi * i / 60; c, q = math.cos(t), math.sin(t); G = Lico((x + 40, r0 * c, ZS + r0 * q), (0, -q, c), (0, c, q), (-1, 0, 0)); G.slupek(-8, 8, 0, r1 - r0, 0, 26, KOSC if USKOKI[j] == 'cien' else KAMIEN)
    kartusze(); L('stropy'); przewiazki(); L('przewiązki'); return L


def kartusze():
    """Między nasadą łuku a początkiem pasa haseł: porcelanowe tarcze ze znakiem Terra Novy."""
    r0, r1 = pas_uskoku(EKRAN_LUKU); x = LICA[EKRAN_LUKU] + 24; rm = (r0 + r1) / 2; F = przod(x)
    for s in (-1, 1):
        t = np.radians(np.linspace(.4, KAT_EKRANU - .2, 6)); siec_ku([[(x, s * r * math.cos(a), ZS + r * math.sin(a)) for r in (r0 + 2, r1 - 2)] for a in t], PORC, (-1, 0, 0)); a = math.radians(KAT_EKRANU / 2); u, v = s * rm * math.cos(a), ZS + rm * math.sin(a)
        F.krazek(u, v, [(108, 0, MOS), (106, 14, MOS), (96, 14, LUPEK), (0, 14, LUPEK)], 28); F.godlo(u, v, 88, w.enamel, MOS, .8, 14)
        for g in (.9, KAT_EKRANU - .6): b = math.radians(g); G = Lico((x, s * r0 * math.cos(b), ZS + r0 * math.sin(b)), (0, -s * math.sin(b), math.cos(b)), (0, s * math.cos(b), math.sin(b)), (-1, 0, 0)); G.kostka(-9, 9, 2, r1 - r0 - 2, 0, 20, MOS)


def przewiazki():
    """Galerie w poprzek uskoków na nogach: kamienna opaska z linią światła, przy nasadzie łuku — głowice."""
    for j, x in enumerate(LICA):
        r0, r1 = PROMIENIE[j], PROMIENIE[j + 1]; F = przod(x); xp = LICA[j - 1] + 16 if j else -30.0
        for s in (-1, 1):
            u0, u1 = sorted((s * (r0 - 14), s * (r1 - 10)))
            for z in POZIOMY:
                F.kostka(u0, u1, z - 26, z + 26, -30, 30 if USKOKI[j] != 'walek' else 92, MARMUR if j % 2 else PORC, 12); F.kostka(u0 + 6, u1 - 6, z - 37, z - 26, -30, 16, ZAR2)
                bok(s * r0, -s).kostka(x + 4, xp - 4, z - 26, z + 26, 0, 16, KAMIEN, 5)
            F.kostka(u0 - 8, u1 + 4, ZS - 150, ZS - 128, -30, 26, MOS, 6); F.kostka(u0 - 8, u1 + 4, ZS - 128, ZS - 40, -30, 38 if USKOKI[j] != 'walek' else 100, PORC, 16); F.kostka(u0 - 16, u1 + 4, ZS - 40, ZS + 6, -30, 54, KOSC, 12); bok(s * r0, -s).kostka(x - 20, xp - 4, ZS - 128, ZS + 6, 0, 26, KAMIEN, 10)


def grzbiet():
    """Wierzch łuku: attyka nad ostatnim uskokiem, dach z żeber i szkła, od miasta druga, prostsza twarz bramy."""
    r = PROMIENIE[-1]; x = LICA[-1]; L = licznik('grzbiet')
    pr = [(r - 14, x + 16, KAMIEN), (r + 6, x + 10, MARMUR), (r + 14, x - 40, MOS), (r + 26, x - 46, PORC), (r + 118, x - 46, PORC), (r + 130, x - 30, KOSC), (r + 130, x + 60, GRA), (r + 60, x + 70, ZAR2), (r + 60, x + 100, KAMIEN), (r + 40, x + 110, KAMIEN), (r + 40, x + 420, MOS), (r + 40, x + 436, SZKLO), (r + 40, x + 1050, MOS), (r + 40, x + 1066, KAMIEN), (r + 40, x + 1500, MOS), (r + 40, x + 1516, SZKLO), (r + 40, -330, MOS), (r + 40, -314, KAMIEN), (r + 40, -110, MARMUR), (r + 90, -100, MARMUR), (r + 90, 0, MARMUR), (r - 40, 0, GRA)]
    a = np.linspace(0, math.pi, 45); P = [[(q, k * math.cos(t), ZS + k * math.sin(t)) for k, q, _ in pr] for t in a]; siec_ku(P, lambda i, j: pr[j][2], (0, 0, 1), kat=24); L('dach')
    F = przod(x - 46)
    for i in range(41):                                                      # attyka: rytm słupków i świateł na czole
        t = math.radians(2 + 4.4 * i); c, q = math.cos(t), math.sin(t); G = Lico((x - 46, (r + 26) * c, ZS + (r + 26) * q), (0, -q, c), (0, c, q), (-1, 0, 0)); G.kostka(-26, 26, 0, 100, 0, 22, MARMUR, 8)
        if i < 40: G = Lico((x - 46, (r + 72) * math.cos(t + .0384), ZS + (r + 72) * math.sin(t + .0384)), (0, -math.sin(t + .0384), math.cos(t + .0384)), (0, math.cos(t + .0384), math.sin(t + .0384)), (-1, 0, 0)); G.kostka(-70, 70, -22, 22, 0, 3, WNETRZE if i % 2 else SZKLO)
    for i in range(21):                                                      # żebra dachu
        t = math.radians(12 + 7.8 * i); c, q = math.cos(t), math.sin(t); G = Lico((0, (r + 40) * c, ZS + (r + 40) * q), (1, 0, 0), (0, -q, c), (0, c, q)); G.kostka(x + 120, -110, -16, 16, 0, 46, MARMUR, 8)
    for s in (-1, 1):                                                        # boki bramy: widać je w szczelinie za cofniętymi kondygnacjami wież
        B = bok(s * r, s); B.prostokat(x + 14, 0, Z_STOP, ZS + 40, 0, KAMIEN)
        for z in POZIOMY: B.kostka(x + 14, 0, z - 24, z + 24, 0, 20, MARMUR, 6)
    L('attyka i żebra')
    # twarz od miasta: pierścień z dwoma pasami okien i nogi stojące w mieście
    k = PROMIENIE; pr = [(k[0], -30, MARMUR), (k[0], 0, MARMUR), (k[0] + 90, 0, ZAR), (k[0] + 100, -20, MARMUR), (k[0] + 110, 0, KAMIEN), (k[2], 0, GRA), (k[2] + 14, -26, SZKLO), (k[4] - 14, -26, GRA), (k[4], 0, MARMUR), (k[4] + 110, 0, KAMIEN), (k[5] + 60, 0, GRA), (k[5] + 74, -26, SZKLO), (k[7] - 90, -26, GRA), (k[7] - 76, 0, MARMUR), (k[7] + 60, 0, MARMUR)]
    _korowod(pr, 32, -900.0, (1, 0, 0)); T = tyl(-26)
    for s in (-1, 1):
        for z in range(-280, 2050, 160): T.polka(*sorted((s * (k[2] + 14), s * (k[4] - 14))), z - 9, z + 9, 0, 22, KAMIEN); T.polka(*sorted((s * (k[5] + 74), s * (k[7] - 90))), z - 9, z + 9, 0, 22, KAMIEN)
        tyl(0).kostka(*sorted((s * (k[0] - 20), s * (k[7] + 60))), ZS - 90, ZS, 0, 40, PORC, 12)
    for i in range(1, 36):
        t = math.pi * i / 36; c, q = math.cos(t), math.sin(t); G = Lico((-26, 0, ZS), (0, q, -c), (0, c, q), (1, 0, 0)); G.slupek(-9, 9, k[2] + 14, k[4] - 14, 0, 24, KAMIEN if i % 3 else MARMUR); G.slupek(-9, 9, k[5] + 74, k[7] - 90, 0, 24, KAMIEN if i % 3 else MARMUR)
    L('od miasta'); L.koniec()


def stopy():
    """Spód filarów bramy: schodkowy rzut domknięty od dołu i zwieszony klin ze światłem pozycyjnym."""
    for s in (-1, 1):
        q = [(-30.0, PROMIENIE[0])]; x0 = -30.0
        for j, x in enumerate(LICA): q += [(x, PROMIENIE[j])] if j == 0 else [(LICA[j - 1], PROMIENIE[j]), (x, PROMIENIE[j])]
        q += [(LICA[-1], PROMIENIE[-1]), (-30.0, PROMIENIE[-1])]; wielokat([(x, s * y, Z_STOP) for x, y in q], TRAWERTYN, (0, 0, -1))
        for j in (k for k, u in enumerate(USKOKI) if u == 'walek'):         # wałki wystają przed obrys uskoków: własne denka
            a, b = pas_uskoku(j); sr, pr = (a + b) / 2, (b - a) / 2; wielokat([(LICA[j] + 24 - pr * 1.05 * math.sin(t), s * (sr - pr * .92 * math.cos(t)), Z_STOP) for t in np.linspace(0, math.pi, 7)], TRAWERTYN, (0, 0, -1))
        with odbicie(s):
            a, b, c = plan(-2280, -60, 2700, 3620, 160), plan(-1900, -300, 2850, 3480, 120), plan(-1300, -900, 3080, 3260, 40)
            slup([(a, Z_STOP - 60), (a, Z_STOP + 2)], MARMUR, POSADZKA, TRAWERTYN); slup([(c, Z_STOP - 640), (b, Z_STOP - 330), (a, Z_STOP - 60)], lambda i, j: KAMIEN if i else TRAWERTYN, dol=GRA)
            slup([(plan(-1250, -950, 3110, 3230, 30), Z_STOP - 668), (plan(-1250, -950, 3110, 3230, 30), Z_STOP - 640)], ZAR, dol=ZAR)


def policzki():
    """Obramienie wylotu kanału: trzy uskoki od ścian kanału do pierwszego uskoku łuku. Zakrywają cięcie pylonów, na wierzchu mają balkony."""
    st = ((Z_PYLONU, -40.0, -240.0, -470.0), (1320.0, -240.0, -430.0, -430.0), (1500.0, -430.0, -640.0, -395.0), (1700.0, -640.0, -860.0, -350.0), (1960.0, -860.0, None, None))
    for s in (-1, 1):
        T = tyl(-8); a, b = sorted((s * Z_PYLONU, s * 1960)); T.prostokat(a, b, DNO_KANALU - 60, st[0][3], 0, KAMIEN); T.pietra(a + 40, b - 40, -2560, -520, .8, 118, 14, 20, MARMUR, 2)      # plecy policzków od strony kanału
        bok(s * 1960, s).prostokat(-860, -30, DNO_KANALU - 60, st[3][3], 0, KAMIEN)
        for i, (y, xa, xb, zg) in enumerate(st[:-1]):
            y1 = st[i + 1][0]; F = przod(xb); B = bok(s * y, -s); u = sorted((s * y, s * y1)); m = PORC if i % 2 else MARMUR; zd = DNO_KANALU - 60
            B.prostokat(xb, xa + 6 if i else -6, zd, zg, 0, KAMIEN); F.prostokat(*u, zd, zg, 0, m); posadzka(zg).prostokat(xb, -10, *sorted((s * y, s * (1960 if i == 3 else y1 + 400))), 0, POSADZKA)
            a, b = sorted((s * (y + 34), s * (y1 - 26))); F.pietra(a, b, zd + 90, zg - 70, .8, 118, 14, 20, KAMIEN); F.kostka(u[0], u[1], zg - 34, zg + 10, 0, 26, MARMUR, 8); F.kostka(u[0], u[1], zg - 44, zg - 34, 0, 16, ZAR)
            for z in (-2350.0, -1620.0, -1050.0): F.kostka(u[0], u[1], z - 14, z + 14, 0, 24, MARMUR, 6); F.kostka(u[0], u[1], z - 22, z - 14, 0, 14, ZAR2)
            B.kostka(xb + 6, xa, zg - 34, zg + 10, 0, 20, MARMUR, 6); B.kostka(xb + 20, xb + 34, zd, zg - 34, 0, 5, ZAR); B.pietra(xb + 60, xa - 24, zd + 90, zg - 70, .8, 118, 14, 12, TRAWERTYN)
            barierka([(xb + 8, s * (y + 8)), (xb + 8, s * (y1 - 4))], zg + 10); los = np.random.default_rng(90 + i); gaj(xb + 34, xa - 20 if i else -60, *sorted((s * (y + 40), s * (y1 - 10))), zg, 7, 34, los); bluszcz(F, u[0] + 6, u[1] - 6, zg + 8, 110, 28, los)


def kolnierz():
    """Tu wrasta Akwedukt: kamienny przyczółek w uskokach łuku przyjmuje wielką arkadę (|Y| 2560–2900) z jej obręczą i dolnym piętrem, a niższy
    obok — galerię z pasażem. Od planety stoi taki sam, ze ślepą niszą, bo tam otoczenia nie ma."""
    if NA_A: przyczolek_grzbietu()
    for s in (-1,) if NA_A else (-1, 1):
        with odbicie(s):
            x0, x1 = -1660.0, LICA[2] + 20; y0, y1 = 2478.0, 2990.0; F = przod(x0)
            for z0, z1, d in ((-6240.0, -5350.0, 0), (-5350.0, -3950.0, 26), (-3950.0, -2560.0, 46)):
                p = plan(x0 + d, x1, y0 + d, y1 - d, 60); 
                def f(L_, u0, u1, h, i, d=d):
                    if i in (0, 4): sciana_wiezy(L_, u0 + 30, u1 - 30, h, 2, 100, 34, PORC if d else KAMIEN, 90)
                    elif i == 6 and s < 0: [L_.kostka(k * (u1 - 46) - 40, k * (u1 - 46) + 40, 0, h - 40, 0, 30, KAMIEN if not d else PORC, 10) for k in (-1, 1)]
                    elif i % 2: L_.kostka(-4, 4, 40, h - 60, 0, 6, ZAR2)
                trzon(p, z0, p, z1, MARMUR if d else TRAWERTYN, f, POSADZKA if z1 < -2600 else None); gzyms(p, z1 - 30, 34, 30, PORC, MOS, ZAR2)
            p = plan(x0, x1, y0, y1, 60); slup([(plan(x0 + 170, x1 - 20, y0 + 130, y1 - 130, 30), -6400), (odsun(p, 40), -6300), (p, -6238)], lambda i, j: KAMIEN if i else TRAWERTYN, dol=GRA); slup([(plan(x0 + 300, x1 - 150, 2704, 2764, 12), -6412), (plan(x0 + 300, x1 - 150, 2704, 2764, 12), -6398)], MOS, dol=ZAR)      # spód: zwieszona konsola, inaczej z dołu widać puste wnętrze
            # hełm przyczółka: schodkowy szczyt nad obręczą, na nim światło pozycyjne
            for z0, z1, d in ((-2562.0, -2380.0, 70), (-2380.0, -2180.0, 140)): p = plan(x0 + d, x1, y0 + d, y1 - d, 50); trzon(p, z0, p, z1, PORC if d < 100 else MARMUR, None, POSADZKA); gzyms(p, z1 - 20, 24, 22, MARMUR, MOS)
            p = plan(x0 + 190, x1 - 160, y0 + 190, y1 - 190, 20); trzon(p, -2180, odsun(p, 56), -1900, MIEDZ, None, MOS); slup([(kolo(x0 + 330, 2734, 16, 8), -1900), (kolo(x0 + 330, 2734, 12, 8), -1870)], POZYCYJNE, POZYCYJNE)
            if s < 0:                                                        # od planety: wysoka nisza w miejscu arkady
                q = nisza(2590, 2878, -5250, -2960, 144, 12); F2 = przod(x0 + 26); F2.okno_w_ramie(q, 44, 40, PORC, MOS, ZAR); przod(x0).okno_w_ramie(nisza(2590, 2878, -6080, -5560, 144, 10), 40, 34, PORC, MOS, ZAR)
                for z in range(-5120, -2960, 130): F2.polka(2590, 2878, z - 9, z + 9, 1, 20, KAMIEN)
                for c in (-48, 48): F2.slupek(2734 + c - 6, 2734 + c + 6, -5250, -2850, 1, 26, KOSC)
            # galeria i szklany pasaż (|Y| 1980–2500): niższy przyczółek z portalem ulicy
            p = plan(-1280, LICA[0] + 20, 1962, 2500, 40); wielokat([(*q_, -4400) for q_ in p], TRAWERTYN, (0, 0, -1)); trzon(p, -4400, p, -3130, KAMIEN, lambda L_, u0, u1, h, i: sciana_wiezy(L_, u0 + 26, u1 - 26, h, 3, 74, 30, MARMUR, 84) if i == 0 else None, POSADZKA); gzyms(p, -3160, 34, 26, MARMUR, MOS, ZAR2); bluszcz(przod(-1280), 1994, 2468, -3126, 190, 28, np.random.default_rng(6), 15); bluszcz(bok(1962, -1), -1238, -270, -3126, 170, 28, np.random.default_rng(7), 17); gaj(-1220, -1090, 2010, 2440, -3130, 8, 40, np.random.default_rng(8)); szpaler([(-1060, 2000), (-300, 2000)], -3130, 76, 34, np.random.default_rng(5))
            if s < 0: przod(-1280).okno_w_ramie(nisza(2110, 2380, -4230, -3520, 135, 10), 34, 26, PORC, MOS, ZAR); [przod(-1280).polka(2110, 2380, z - 6, z + 6, 1, 14, KAMIEN) for z in range(-4140, -3480, 90)]


PRZYCZOLEK = dict(x=-1720.0, y0=1962.0, y1=3010.0, z=-1230.5)      # wierzch na wysokości ulicy na pierwszym tarasie zejścia (−3600 + 59,5 + 22 × 105)
def przyczolek_grzbietu():
    """Miasto A, od kosmosu: kręgosłup Grzbietu z kaskadą tarasów kończy się na kamiennym przyczółku w uskokach łuku. Ulica tarasu przechodzi
    na jego wierzch i pod łukiem dochodzi do bramy. Bok od toru jest elewacją, bo mija ją każdy odjeżdżający."""
    q = PRZYCZOLEK; x0, y0, y1, zt = (q[k] for k in ('x', 'y0', 'y1', 'z')); x1 = LICA[0] + 20; los = np.random.default_rng(29)
    for z0, z1, d in ((-6240.0, -5350.0, 0), (-5350.0, -3950.0, 0), (-3950.0, -2560.0, 0), (-2560.0, zt, 0)):
        p = plan(x0 + d, x1, y0 + d, y1, 60)
        def f(L_, u0, u1, h, i):
            if i == 6: sciana_wiezy(L_, u0 + 40, u1 - 40, h, 4, 100, 34, PORC, 110)
            elif i == 0:                                                     # bok od toru: arkada
                n = 5; du = (u1 - u0 - 60) / n
                for k in range(n):
                    c = u0 + 30 + (k + .5) * du; L_.okno_w_ramie(nisza(c - du * .32, c + du * .32, 120, h - 150 - du * .32, du * .32, 8), 22, 24, PORC, MOS, ZAR)
                    for v in np.arange(210, h - 170, 92): L_.polka(c - du * .32, c + du * .32, v - 6, v + 6, 1, 16, KAMIEN)
                for k in range(n + 1): c = u0 + 30 + k * du; L_.kostka(c - 20, c + 20, 20, h - 60, 0, 40, MARMUR if k % 2 else PORC, 10)
            elif i % 2: L_.kostka(-4, 4, 40, h - 60, 0, 6, ZAR2)
        trzon(p, z0, p, z1, MARMUR if z0 > -4000 else KAMIEN, f, POSADZKA if z1 == zt else None); gzyms(p, z1 - 36, 40, 34, PORC, MOS, ZAR2 if z1 < zt else ZAR)
    p = plan(x0, x1, y0, y1, 60); slup([(plan(x0 + 300, x1 - 80, y0 + 220, y1 - 220, 30), -6420), (odsun(p, 60), -6310), (p, -6238)], lambda i, j: KAMIEN if i else TRAWERTYN, dol=ZAR2)
    # taras: aleja przedłuża ulicę miasta, przy balustradzie szpaler nad torem
    P = posadzka(zt); szpaler([(x0 + 60, y0 + 34), (x1 - 40, y0 + 34)], zt, 58, 24, los); barierka([(x0 + 8, y0 + 6), (x1, y0 + 6)], zt + 4, 10)
    for a, b in ((x0 + 330, -1010.0), (-960.0, x1 - 60)): P.kostka(a, b, y0 + 110, y0 + 230, 0, 10, MARMUR, 4); P.prostokat(a + 10, b - 10, y0 + 120, y0 + 220, 10.6, TRAWA); gaj(a + 34, b - 34, y0 + 140, y0 + 200, zt + 10, round((b - a) / 26), 34, los)
    bluszcz(bok(y0, -1), x0 + 70, x1 - 30, zt + 2, 150, 36, los, 20)


# ── Rozeta ──
BURSZTYN = (.62, .285, .050); JASNY = (.72, .46, .17); ROZ = (.40, .060, .040); MODRY = (.035, .130, .52); LODOWY = (.14, .34, .70); GRANAT = (.012, .026, .115)


def _szklo(barwa, moc): return (*(min(1.6, c * moc) for c in barwa), .81)      # witraż: barwa razy moc, świeci od środka


def _miedzy(a, b, t): return tuple(p + (q - p) * t for p, q in zip(a, b))


def _tarcza(F, cu, cv, r, h, m):
    """Okrągły witraż z kwater: zewnętrzny wieniec na przemian w granacie i błękicie, w nim jaśniejsze kliny, w środku bursztynowe oko."""
    v, f, c = [], [], []; P = lambda q, t: F.p(np.array([cu + q * math.cos(t), cv + q * math.sin(t)]), h)
    for r0, r1, n, barwy in ((.70, 1.0, 16, (GRANAT, MODRY)), (.34, .70, 16, (LODOWY, MODRY)), (.18, .34, 8, (BURSZTYN, ROZ))):
        for i in range(n):
            a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n; o = len(v); v += [P(r * r0, a), P(r * r1, a), P(r * r1, b), P(r * r0, b)]; f.append((o, o + 1, o + 2, o + 3)); c.append(_szklo(barwy[i % 2], m))
    F._dodaj(v, f, np.array(c), 1); F.krazek(cu, cv, [(r * .19, h, MOS), (r * .17, h + 14, _szklo(JASNY, .9 * m)), (0, h + 14, _szklo(JASNY, .9 * m))], 12)


def _platek(r0, r1, sz, n=9):
    """Płatek w układzie promienia (u w poprzek, v wzdłuż): od ostrego wierzchołka przy środku, najszerszy w dwóch trzecich, łagodny szczyt."""
    t = np.linspace(0, 1, n + 1); v = r0 + (r1 - r0) * t; s = sz * np.sin(np.pi * t ** 1.35) ** .82; s[0] = s[-1] = 0; return np.concatenate([np.stack([s, v], 1), np.stack([-s, v], 1)[-2:0:-1]])


def rozeta():
    """Dwanaście płatków i dwanaście kół w pierścieniu średnicy 2260 m: maswerk z porcelany i mosiądzu po obu stronach, między laskami witraż.
    Światło jest w barwach wierzchołków, więc z 29 km rozeta świeci tak samo jak z bliska."""
    L = licznik('rozeta'); N = 12
    for kier in (-1, 1):
        x = X_ROZ + kier * 60; F = Lico((x, 0, Z_ROZ), (0, kier, 0), (0, 0, 1), (kier, 0, 0)); g = 1.0 if kier < 0 else .62; bogato = kier < 0
        # tło: pokoje za szkłem; pierścień zewnętrzny z galerią
        F.krazek(0, 0, [(R_ROZ - 40, -34, SZKLO), (0, -34, SZKLO)], 48)
        F.krazek(0, 0, [(R_ROZ + 34, -40, PORC), (R_ROZ + 34, 96, PORC), (R_ROZ - 6, 118, MOS), (R_ROZ - 16, 112, KOSC), (R_ROZ - 22, 84, KOSC), (R_ROZ - 58, 84, MOS), (R_ROZ - 66, 78, ZAR), (R_ROZ - 74, 40, GRA), (R_ROZ - 74, -34, GRA)], 64 if bogato else 40)
        for i in range(72 if bogato else 0):
            a = 2 * math.pi * i / 72; c, q = math.cos(a), math.sin(a); G = Lico(F.p((R_ROZ - 40) * np.array([c, q]), 84.0), F.u * -q + F.v * c, F.u * c + F.v * q, F.w); G.kostka(-15, 15, -9, 9, 0, 2, WNETRZE if i % 6 else LUPEK)
        for i in range(N):
            a = 2 * math.pi * (i + .5) / N; c, q = math.cos(a), math.sin(a); er, et = F.u * c + F.v * q, F.u * -q + F.v * c; G = Lico(F.o, et, er, F.w)      # układ płatka: v wzdłuż promienia
            # płatek: witraż w sześciu pasach od jasnego środka po czerwień szczytu
            P = _platek(236, 742, 152); n = 9; pas = [(P[k], P[(len(P) - k) % len(P)]) for k in range(n + 1)]; v, f, kol = [], [], []
            for k in range(n):
                t = k / (n - 1); b = _miedzy(JASNY, BURSZTYN, min(1, t * 2)) if t < .5 else _miedzy(BURSZTYN, ROZ, (t - .5) * 2)
                for m in range(4):
                    l = lambda q_, m_: q_[0] + (q_[1] - q_[0]) * m_ / 4
                    o = len(v); v += [*G.p(np.array([l(pas[k], m), l(pas[k], m + 1), l(pas[k + 1], m + 1), l(pas[k + 1], m)]), 0.0)]; f.append((o, o + 1, o + 2, o + 3)); kol.append(_szklo(b, g * (1.05 if m in (1, 2) else .72) * (1 - .13 * ((k + m) % 2))))
            p0, p1, p2 = v[20], v[21], v[22]; ok = np.cross(np.subtract(p1, p0), np.subtract(p2, p0)) @ F.w > 0; R.dodaj(v, [q_ if ok else q_[::-1] for q_ in f], np.array(kol), None, 1)
            G.pas(P, [(-34, -34, KOSC), (-30, 40, PORC), (-14, 62, MOS), (-8, 60, PORC), (8, 34, GRA), (8, 0, GRA)], True, 30)
            G.kreska([(0, 250), (0, 730)], 16, 44, MOS)
            if bogato: [G.kreska([(-s_, v_ - 26), (0, v_ + 12), (s_, v_ - 26)], 11, 34, KOSC) for v_, s_ in ((400, 104), (520, 146), (640, 136))]
            # koło zewnętrzne: czwórliść w błękicie z ciepłym okiem
            b = 2 * math.pi * i / N; cu, cv = 872 * math.cos(b), 872 * math.sin(b); r = 172
            F.krazek(cu, cv, [(r + 26, -34, KOSC), (r + 22, 50, PORC), (r + 6, 70, MOS), (r, 66, PORC), (r - 14, 34, GRA), (r - 14, 0, GRA)], 26 if bogato else 16)
            F.krazek(cu, cv, [(r - 14, 0, _szklo(GRANAT, 1.0 * g)), (118, 0, _szklo(MODRY, .8 * g)), (70, 0, _szklo(LODOWY, .8 * g)), (46, 0, _szklo(BURSZTYN, 1.1 * g)), (0, 0, _szklo(JASNY, 1.1 * g))], 16)
            for k in range(6 if bogato else 0): t = b + k * math.pi / 3; F.kreska([(cu + 40 * math.cos(t), cv + 40 * math.sin(t)), (cu + (r - 12) * math.cos(t), cv + (r - 12) * math.sin(t))], 12, 36, KOSC)
            # trójkąty między kołami: małe oczka przy pierścieniu
            t = 2 * math.pi * (i + .5) / N; F.krazek(985 * math.cos(t), 985 * math.sin(t), [(74, -34, KOSC), (72, 44, PORC), (54, 50, MOS), (48, 0, _szklo(BURSZTYN, .95 * g)), (0, 0, _szklo(JASNY, 1.0 * g))], 12)
        L('płatki i koła' if bogato else 'od miasta')
        F.krazek(0, 0, [(262, -34, KOSC), (258, 70, PORC), (236, 92, MOS), (226, 88, PORC), (206, 50, GRA), (204, 20, _szklo(BURSZTYN, .8 * g)), (160, 20, MOS), (156, 34, LUPEK), (0, 34, LUPEK)], 40)
        F.godlo(0, 0, 150, w.enamel, MOS, .9, 34)
    L('oko'); L.koniec()


def tympanon():
    """Ściana łuku wokół rozety: maswerk z kół w pachwinach, pod nim płaski łuk nad wylotem kanału z linią światła na podniebieniu."""
    r = PROMIENIE[0]; z0, h = LUK_KANALU; n = 28; a = np.linspace(0, math.pi, n + 1); dol = np.stack([r * np.cos(a), z0 + h * np.sin(a)], 1); L = licznik('tympanon')
    b = np.linspace(0, math.pi, 41); gora = np.stack([r * np.cos(b), ZS + r * np.sin(b)], 1); t = np.linspace(0, 2 * math.pi, 48, endpoint=False); dziura = np.stack([(R_ROZ + 30) * np.cos(t), Z_ROZ + (R_ROZ + 30) * np.sin(t)], 1)
    obr = np.concatenate([[(r, ZS)], gora[1:-1], [(-r, ZS)], dol[::-1]])      # obrys przeciwny do zegara: łuk górą od prawej do lewej, dołem z powrotem
    kola = [(s * y, z, q) for s in (-1, 1) for y, z, q in ((1420, 1910, 330), (1735, 1545, 105), (905, 1890, 105))]; otw = [np.stack([y + q * np.cos(t[::2]), z + q * np.sin(t[::2])], 1) for y, z, q in kola]
    for kier in (-1, 1):
        F = przod(X_ROZ - 90) if kier < 0 else tyl(X_ROZ + 110); F.plyta(obr, 0, MARMUR, [dziura, *otw]); F.pas(dol, [(-4, -8, MARMUR), (-4, 40, PORC), (-60, 40, MOS), (-70, 34, GRA), (-70, 4, ZAR), (-92, 4, PORC), (-130, 26, PORC), (-140, 0, PORC)][::-1], False, 24, False)
        for y, z, q in kola:
            u = y; F.krazek(u, z, [(q + 34, 0, PORC), (q + 30, 34, PORC), (q + 6, 44, MOS), (q, 40, KOSC), (q - 10, 10, KOSC), (q - 10, -96, KOSC)], 28); _tarcza(F, u, z, q - 8, -96, .95 if kier < 0 else .6)
            for k in range(8): t_ = k * math.pi / 4 + .39; F.kreska([(u + q * .3 * math.cos(t_), z + q * .3 * math.sin(t_)), (u + (q - 6) * math.cos(t_), z + (q - 6) * math.sin(t_))], 14, 30, KOSC, -90)
    # wysokie ostrołuki między rozetą a ościeżem: witraż od błękitu dołu po bursztyn szczytu
    for kier in (-1, 1):
        F = przod(X_ROZ - 90) if kier < 0 else tyl(X_ROZ + 110)
        for s in (-1, 1):
            for y, zg in ((1300, 3080), (1492, 2900), (1684, 2620)):
                q = ostroluk(s * y - 66, s * y + 66, 2310, zg - 114, 5); F.pas(q, [(-24, 0, PORC), (-24, 30, PORC), (-6, 36, MOS), (0, 26, GRA), (0, 3, GRA)]); n = max(1, round((zg - 114 - 2310) / 96)); d = (zg - 114 - 2310) / n
                for i in range(n):                                           # kwatery: ciemny granat, w każdej romb, na przemian błękit i bursztyn
                    a_ = 2310 + i * d; c = a_ + d / 2; F.prostokat(s * y - 63, s * y + 63, a_ + 3, a_ + d - 3, 3, _szklo(MODRY if i % 2 else GRANAT, 1.0)); F.plyta([(s * y - 46, c), (s * y, c - d * .36), (s * y + 46, c), (s * y, c + d * .36)], 3.6, _szklo(BURSZTYN if i % 2 else LODOWY, .8))
                F.plyta(np.concatenate([[(s * y - 63, zg - 111), (s * y + 63, zg - 111)], q[3:-1]]), 3, _szklo(BURSZTYN, 1.0)); [F.polka(s * y - 66, s * y + 66, 2310 + i * d - 4, 2310 + i * d + 4, 3, 16, KOSC) for i in range(1, n + 1)]
    przod(0).oscieze(dol, -X_ROZ - 110, -X_ROZ + 90, KAMIEN, False); L('ściana'); L.koniec()
