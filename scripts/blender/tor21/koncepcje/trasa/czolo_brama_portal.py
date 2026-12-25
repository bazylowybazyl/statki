# CZOŁO „BRAMA” · blok trzech portali między filarami wielkiego łuku. Skrajnie pasów są nietykalne, więc między portalami stoją smukłe filary
# (Y 1006…1247), a bogactwo ościeży idzie w głąb i w górę: archiwolty z czterech wałków, w każdym cofnięciu linia światła. Nad łukami fryz ze
# znakami, pas haseł na całą szerokość, attyka i wiszący ogród, za którym leży dno kanału miasta. Za blokiem zaczyna się muszla tunelu.
import math
import numpy as np
from czolo_brama_bryly import *
from czolo_brama_wymiary import *

W = PROMIENIE[0]                                     # blok wypełnia światło wielkiego łuku
RAMA = 108.0                                         # szerokość archiwolty; dwie obok siebie mieszczą się na filarze
GL = 330.0                                           # o tyle otwór leży za licem bloku
EKRAN_NADPROZA = dict(y=1905.0, dol=-2392.0, gora=-2142.0)
# Miasto A z tunelem pod kanałem: środkowy portal jest otwarty i wchodzi w niego tor główny. `baza.BRAMA_TUNEL` = obrys tego tunelu (y, z bezwzględne,
# przeciwnie do zegara); None — dzisiejsza Brama z wrotami. Ustawia go `koncepcje/lewa/przerobki.py`, które robi część `brama-srodek-otwarta`.
TUNEL_A = getattr(baza, 'BRAMA_TUNEL', None) if NA_A else None


def otwory(d=0.0, n=20):
    """Trzy otwory portali powiększone o `d`: główny z płaskim łukiem i dwa boczne z półkolem; obrysy od posadzki."""
    g = nisza(-Y_GL - d, Y_GL + d, PODLOGA, Z_GL, STRZALKA + d, n + 8); b = [nisza(s * Y_BO - R_BO - d, s * Y_BO + R_BO + d, PODLOGA, Z_BO, R_BO + d, n) for s in (-1, 1)]; return [g, *b]


def lico():
    L = licznik('portale'); F = przod(X_PORTALU); d = RAMA
    # ściana bloku z trzema otworami w obrysie archiwolt; filary między nimi to już same wałki
    zew = [(-W - 6, -4700), (W + 6, -4700), (W + 6, -2440), (-W - 6, -2440)]; F.plyta(zew, 0, MARMUR, otwory(d - 2))
    L('ściana')
    for k, q in enumerate(otwory()):
        sz = d; wys = lambda t: t * GL                                       # cztery wałki, cofnięte coraz głębiej; ostatnia linia światła tuż przy skrajni
        pr = [(-sz, 0, PORC), (-sz, 18, PORC), (-sz * .86, 26, PORC), (-sz * .74, 14, MOS), (-sz * .70, -10, GRA), (-sz * .70, -60, JASNE), (-sz * .62, -64, (KOSC, MARMUR)), (-sz * .48, -52, (KOSC, MARMUR)), (-sz * .42, -78, MOS), (-sz * .40, -90, GRA), (-sz * .40, -142, JASNE), (-sz * .33, -146, PORC),
              (-sz * .22, -134, PORC), (-sz * .15, -156, MOS), (-sz * .13, -168, GRA), (-sz * .13, -226, JASNE), (-sz * .07, -230, KOSC), (0, -240, KOSC), (0, -GL, MOS)]
        F.pas(otwarta(q), pr, False, 24)
    L('archiwolty')
    # głowice filarów i cokoły: na filarach między portalami i przy wielkim łuku
    for s in (-1, 1):
        for a, b in ((Y_GL + 6, Y_BO - R_BO - 6), (Y_BO + R_BO + 6, W + 4)):
            u = sorted((s * a, s * b))
            for z0, z1, h, m in ((Z_BO - 44, Z_BO - 30, 34, MOS), (Z_BO - 30, Z_BO + 10, 44, PORC), (Z_BO + 10, Z_BO + 22, 58, MARMUR), (PODLOGA - 40, PODLOGA + 90, 60, KAMIEN), (PODLOGA + 90, PODLOGA + 104, 48, MOS)): F.kostka(*u, z0, z1, 0, h, m, 6, True)
            F.kostka(*u, PODLOGA + 104, Z_BO - 44, 0, 6, KAMIEN, 0, True); m_ = (u[0] + u[1]) / 2
            for k in (-.3, 0, .3): c = m_ + k * (u[1] - u[0]); F.kostka(c - 13, c + 13, PODLOGA + 104, Z_BO - 44, 0, 34 if k == 0 else 24, PORC if k == 0 else KOSC, 9, True)
        # główny filar idzie wyżej: wiązka służek od głowicy po fryz, w niej okna klatki schodowej
        u = sorted((s * 1122, s * 1142)); F.kostka(*u, Z_BO + 22, -2700, 0, 40, PORC, 8)
    L('filary')
    fryz(F); L('fryz i attyka'); przejazd(); L('przejazdy'); prog(); L('próg'); ogrod(); L('ogród'); L.koniec()


def fryz(F):
    """Pachwiny ze znakiem, zwornik głównego łuku, belkowanie, rama pasa haseł i attyka z galerią okien."""
    for s in (-1, 1):
        u, v = s * 1500, -2700; F.krazek(u, v, [(196, 0, PORC), (192, 26, PORC), (166, 34, MOS), (158, 28, GRA), (156, 8, LUPEK), (0, 8, LUPEK)], 40); F.godlo(u, v, 142, w.enamel, MOS, .7, 8)
        for a, b, c, e in ((1760, 1930, -2940, -2480), (1130, 1262, -2660, -2480)):
            q = sorted((s * a, s * b)); F.pietra(q[0] + 10, q[1] - 10, c + 10, e - 10, 1.0, 46, 8, 12, KAMIEN); F.pas(np.array([(q[0] + 10, c + 10), (q[1] - 10, c + 10), (q[1] - 10, e - 10), (q[0] + 10, e - 10)]), [(-12, 0, PORC), (-12, 20, PORC), (0, 20, MOS), (0, 1, MOS)])
    for s in (-1, 1):                                                        # ciosy ściany i gałązki światła w pachwinach
        F.spoiny(*sorted((s * 1866, s * 1948)), -3290, -2960, 44, 41, .5, TRAWERTYN, 2.0)
        for r in (214, 226): F.krazek(s * 1500, -2700, [(r + 3, 0, MOS), (r + 3, 5, MOS), (r - 3, 5, MOS), (r - 3, 0, MOS)], 40)
        for i in range(16): t = i * math.pi / 8 + .2; F.krazek(s * 1500 + 245 * math.cos(t), -2700 + 245 * math.sin(t), [(9, 0, MOS), (7, 6, ZAR), (0, 6, ZAR)], 6) if abs(math.sin(t) * 245 - 20) < 215 else None
    F.kostka(-74, 74, -2590, -2424, 0, 66, PORC, 16); F.kostka(-54, 54, -2578, -2440, 66, 78, MOS, 6); F.krazek(0, -2506, [(48, 78, LUPEK), (48, 88, LUPEK), (42, 92, MOS), (38, 92, ZAR), (0, 92, ZAR)], 24)
    # belkowanie: profil przez całą szerokość bloku, w środku wnęka ekranu
    x = X_PORTALU; e = EKRAN_NADPROZA; pr = [(x, -2470, MARMUR), (x - 26, -2466, ZAR), (x - 40, -2452, PORC), (x - 74, -2440, PORC), (x - 74, -2420, MOS), (x - 62, -2412, PORC), (x - 62, e['dol'] - 4, GRA), (x - 40, e['dol'] - 2, CIEN), (x - 40, e['gora'] + 2, GRA), (x - 62, e['gora'] + 4, PORC),
         (x - 62, -2122, MOS), (x - 80, -2112, PORC), (x - 80, -2094, ZAR), (x - 60, -2084, KOSC), (x - 60, -1980, MARMUR), (x - 110, -1964, PORC), (x - 128, -1940, PORC), (x - 128, -1912, MOS), (x - 116, -1900, POSADZKA), (x + 40, -1900, POSADZKA)]
    listwa_y(pr, -W - 8, W + 8); [zaslep_y(pr, s * (W + 8), MARMUR, s, x + 40) for s in (-1, 1)]; G = przod(x - 60)
    for i in range(32): a = -W + 24 + i * (2 * W - 48) / 32; G.kostka(a + 14, a + (2 * W - 48) / 32 - 14, -2070, -1996, 0, 3, WNETRZE if i % 4 != 1 else SZKLO); G.kostka(a - 10, a + 10, -2084, -1980, 0, 16, MARMUR, 4)
    for i in range(20): a = -W + (i + .5) * W / 10; przod(x - 74).kostka(a - 34, a + 34, -2438, -2424, 0, 8, MOS)
    barierka([(x - 118, -W), (x - 118, W)], -1900)


def przejazd():
    """Wnętrza portali od ościeży do muszli: podniebienia z żebrami i światłem, ściany filarów z galeriami, posadzka na wysokości klingi."""
    F = przod(X_PORTALU); xl, zl = -44.0, -2872.0; g1 = X_PORTALU - 6.0; ile = 4                      # w = −x: koniec przejazdu 6 m za krawędzią miasta, zachodzi na muszlę
    for k, q in enumerate(otwory()):
        if NA_A and TUNEL_A is None and not k: wrota(q); continue
        F.oscieze(q, g1 if k else X_PORTALU - xl, -GL, [POSADZKA] + [KAMIEN if k else KOSC] * (len(q) - 2) + [KAMIEN if k else KOSC]); li = otwarta(q)
        for i in range(ile):
            a = -GL - 70 - i * (-g1 - GL - 90) / ile; F.pas(li, [(0, a, PORC), (-.1, a, PORC), (2.2, a, PORC), (2.2, a - 16, JASNE), (2.2, a - 40, PORC), (2.2, a - 56, PORC), (0, a - 56, PORC)], False, 24, False, True)
    if NA_A and TUNEL_A is None:                                             # za bocznymi portalami jest ślepy szyb kadłuba, środkowy zamykają wrota
        for s in (-1, 1): luneta_boczna(s); okna_filarow(((s * (Y_BO - R_BO), s), (s * (Y_BO + R_BO), -s)))
        postumenty(); return
    # luneta: nad muszlą tunelu łuk portalu domyka ściana z zegarem ruchu i oknami dyspozytorni
    q = otwory()[0]; G = przod(xl); m = luk_elipsy(0, Z_GL, Y_GL + 6, STRZALKA + 6, 0, 180, 48); m = m[m[:, 1] > zl + 1]; G.plyta(np.concatenate([[(m[-1, 0], zl), (m[0, 0], zl)], m]), 0, KOSC); listwa_y([(xl, zl + 34, PORC), (xl - 26, zl + 30, MOS), (xl - 30, zl + 14, JASNE), (xl - 24, zl + 4, PORC), (xl - 10, zl, KAMIEN), (6, zl, KAMIEN)], -Y_GL + 1, Y_GL - 1)
    for i in range(-6, 7):
        if i: c = i * 132; h = 40 + 118 * math.sqrt(max(0, 1 - (c / Y_GL) ** 2)); G.okno_w_ramie(nisza(c - 46, c + 46, zl + 48, zl + 48 + h * .55, 40, 5), 9, 8, PORC, MOS, ZAR)
    G.krazek(0, zl + 142, [(84, 0, PORC), (82, 14, MOS), (72, 16, LUPEK), (0, 16, LUPEK)], 28); G.godlo(0, zl + 142, 62, w.enamel, MOS, .7, 16)
    for s in (-1, 1): bok(s * Y_GL, -s).prostokat(xl - 2, 6, PODLOGA, zl, 0, KOSC)      # za lunetą przejazd ma płaski strop, wyżej jest już dno kanału
    for s in (-1, 1): okna_filarow(((s * Y_GL, -s), (s * (Y_BO - R_BO), s), (s * (Y_BO + R_BO), -s)))
    for s in (-1, 1): luneta_boczna(s)
    od_tunelu(zl)
    # posadzka: kontynuacja tafli tunelu, linie prowadzenia ruchu przy skrajniach
    postumenty(); P = posadzka(PODLOGA); P.prostokat(X_PORTALU - 4, X_PORTALU + GL + 2, -W, W, -.4, POSADZKA); P.prostokat(xl - 2, 6, -Y_GL, Y_GL, 0, POSADZKA)      # ostatnie 50 m pod lunetą: dalej jest już podłoga tunelu
    for y in (-620, 640): P.prostokat(X_PORTALU + GL, 0, y - 4, y + 4, 1, ZAR)


def okna_filarow(sciany):
    """Okna obsługi w ścianach filarów: [(y, zwrot), …]."""
    for y, n in sciany:
        B = bok(y, n)
        for x0, x1 in ((-540, -440), (-420, -320), (-280, -180), (-160, -60)):
            for z0, z1 in ((-4180, -3990), (-3930, -3740), (-3680, -3490)): B.pietra(x0, x1, z0, z1, 1.2, 48, 6, 1.6, KAMIEN)


def wrota(q):
    """Miasto A: tor wyjeżdża górą, więc środkowy portal prowadzi tylko do hal wyrzutni i jest zamknięty. W głębi ościeża dwa skrzydła
    kasetonowych wrót z brązu, nad nimi oszklona dyspozytornia z herbem w wieńcu światła, przed progiem taras z ogrodem nad przepaścią."""
    xw = X_PORTALU + GL; F = przod(xw); z0, z1, z2 = PODLOGA, -3230.0, -3090.0; F.plyta(q, 0, KAMIEN)
    F.kostka(-Y_GL, Y_GL, z1, z2, 0, 74, PORC, 16); F.kostka(-Y_GL, Y_GL, z1 - 16, z1, 0, 52, ZAR); F.kostka(-Y_GL, Y_GL, z2, z2 + 12, 0, 88, MOS, 4)
    for s in (-1, 1):
        for a, b, m, h in ((Y_GL - 96, Y_GL - 2, PORC, 66), (Y_GL - 132, Y_GL - 108, MOS, 40)): u = sorted((s * a, s * b)); F.kostka(*u, z0, z1, 0, h, m, 12)
        u = sorted((s * 10, s * (Y_GL - 134))); F.prostokat(*u, z0 + 6, z1 - 18, 6, MOS); n, k = 5, 6; du, dv = (u[1] - u[0]) / n, (z1 - 18 - z0 - 6) / k      # skrzydło: rama i kasetony
        for i in range(n):
            for j in range(k):
                a, b, c, d = u[0] + i * du + 12, u[0] + (i + 1) * du - 12, z0 + 6 + j * dv + 12, z0 + 6 + (j + 1) * dv - 12; okna = j == k - 1 or (i + j) % 4 == 1
                F.pas(np.array([(a, c), (b, c), (b, d), (a, d)]), [(0, 6, MOS), (0, 26, PORC), (8, 26, PORC), (14, 12, MOS), (20, 4, GRA)], True, 20); F.prostokat(a + 19, b - 19, c + 19, d - 19, 4.5, SZKLO if okna else LUPEK)
                if okna: F.slupek((a + b) / 2 - 3, (a + b) / 2 + 3, c + 19, d - 19, 5, 12, MOS)
                elif (i + j) % 2: F.krazek((a + b) / 2, (c + d) / 2, [(34, 5, MOS), (32, 16, MOS), (22, 18, PORC), (0, 20, PORC)], 14)
        F.kostka(*sorted((s * 3, s * 11)), z0 + 6, z1 - 18, 4, 34, ZAR)      # światło w szczelinie między skrzydłami
        F.krazek(s * 96, -3790, [(46, 6, MOS), (44, 44, MOS), (30, 48, MOS), (28, 30, GRA), (0, 30, GRA)], 20)
    # dyspozytornia: wachlarz okien wokół herbu
    zc = z2 + 14; F.krazek(0, zc + 205, [(196, 0, PORC), (192, 40, PORC), (170, 52, MOS), (164, 44, GRA), (160, 40, ZAR), (146, 40, ZAR), (142, 30, LUPEK), (0, 30, LUPEK)], 40); F.godlo(0, zc + 205, 132, w.enamel, MOS, .7, 30)
    for s in (-1, 1):
        for i in range(5):
            c = s * (286 + i * 142); h = 150 + 300 * math.sqrt(max(0, 1 - (c / Y_GL) ** 2)); F.okno_w_ramie(nisza(c - 54, c + 54, zc + 24, zc + h * .62, 54, 8), 12, 16, PORC, MOS, ZAR)
            for z in np.arange(zc + 74, zc + h * .62, 52): F.polka(c - 54, c + 54, z - 4, z + 4, 1, 12, KAMIEN)
    # taras: posadzka ościeża, dwa rzędy drzew w donicach i misa z wodą na osi
    P = posadzka(PODLOGA); P.prostokat(X_PORTALU - 4, xw + 2, -Y_GL, Y_GL, 1, POSADZKA); los = np.random.default_rng(58)
    for s in (-1, 1): u = sorted((s * 190, s * 860)); P.kostka(X_PORTALU + 40, X_PORTALU + 150, *u, 1, 14, MARMUR, 4); P.prostokat(X_PORTALU + 48, X_PORTALU + 142, u[0] + 8, u[1] - 8, 14.6, TRAWA); gaj(X_PORTALU + 66, X_PORTALU + 124, u[0] + 24, u[1] - 24, PODLOGA + 14, 12, 34, los)
    P.kostka(X_PORTALU + 40, X_PORTALU + 150, -120, 120, 1, 16, PORC, 5); P.prostokat(X_PORTALU + 50, X_PORTALU + 140, -110, 110, 16.6, WODA); barierka([(X_PORTALU - 60, -Y_GL + 6), (X_PORTALU - 60, Y_GL - 6)], PODLOGA + 2, 10)


def filary_szyny():
    """Miasto A: klinga główna przechodzi nad ogrodem na bloku portali (oś na wysokości 0) i leży na dwóch kamiennych jarzmach. Siodło ma
    dokładny przekrój jej brzucha, zapas 9 m, jak widełki estakady."""
    import szyny
    spod = lambda y: szyny.brzeg('glowna', y)[0]; ys = np.linspace(-90, 496, 15); gora = [(y, spod(y) + 9) for y in ys]
    for xs in (-655.0, -235.0):
        for a, b, d, m in ((-46, 46, 0, PORC), (-58, 58, 26, MOS)):
            obr = np.array([(-110 + d, -985), (516 - d, -985), (500 - d, spod(496 - d) - d * .6), *[(y, z - d * .6) for y, z in gora[::-1] if -90 + d <= y <= 496 - d], (-96 + d, spod(-90 + d) - d * .6)])
            przod(xs + a).plyta(obr, 0, m); tyl(xs + b).plyta(obr, 0, m)
            for (y0, za), (y1, zb) in zip(obr, np.roll(obr, -1, 0)): n = (zb - za, y0 - y1); wielokat([(xs + a, y0, za), (xs + b, y0, za), (xs + b, y1, zb), (xs + a, y1, zb)], m, (0, *(np.array(n) * (1 if (n[0] * ((y0 + y1) / 2 - 205) + n[1] * ((za + zb) / 2 + 940)) > 0 else -1))))
        p = plan(xs - 74, xs + 74, -60, 466, 26); g = plan(xs - 60, xs + 60, 10, 396, 22); s = plan(xs - 96, xs + 96, -90, 496, 30)
        slup([(s, -1900), (s, -1868)], MARMUR, POSADZKA); trzon(g, -1868, g, -1110, KAMIEN, lambda L_, u0, u1, h, i: L_.pietra(u0 + 34, u1 - 34, 60, h - 60, .8, 86, 10, 14, MARMUR) if i % 2 == 0 and u1 - u0 > 80 else None)
        slup([(g, -1110), (p, -1030), (p, -985)], lambda i, j: (KOSC, PORC)[min(i, 1)], PORC); gzyms(p, -1024, 30, 14, PORC, MOS, ZAR); gzyms(g, -1500, 26, 12, MARMUR, MOS, ZAR2)


def luneta_boczna(s):
    """Pas boczny: na ostatnich 156 m przejazdu strop jest płaski, 3 m nad skrajnią, a półkole nad nim zamykają z obu stron przeszklone lunety.
    Za nimi, w przęśle granicznym, zostają łęki ostatniego filara akweduktu, które inaczej wisiałyby ucięte w świetle portalu."""
    xs, z0, ym = -150.0, Z_BO + 1.0, s * Y_BO; r = R_BO + .5
    siec_ku([[(x, y, z0) for y in (ym - r, ym - 6, ym + 6, ym + r)] for x in (xs, 7.0)], lambda i, j: JASNE if j == 1 else KOSC, (0, 0, -1), kat=1)
    for F, wyst in ((przod(xs), 1.0), (tyl(6.0), .4)):
        m = luk_elipsy(ym, Z_BO, r, r, 0, 180, 24); m = m[m[:, 1] > z0 + .5]; F.plyta(np.concatenate([[(ym - r, z0), (ym + r, z0)], m]), 0, KOSC)
        q = luk_elipsy(ym, z0 + 46, 208, 208, 0, 180, 12); F.okno_w_ramie(q, 24, 14 * wyst, PORC, MOS, ZAR, LUPEK if TUNEL_A is not None and wyst < 1 else None)
        for k in (-1, 0, 1): F.slupek(ym + k * 92 - 5, ym + k * 92 + 5, z0 + 46, z0 + 46 + math.sqrt(208 ** 2 - (92 * k) ** 2) - 4, 1, 12 * wyst, KAMIEN)
        F.polka(ym - 176, ym + 176, z0 + 150, z0 + 158, 1, 12 * wyst, KAMIEN)
    listwa_y([(xs, z0 + 26, PORC), (xs - 18, z0 + 23, MOS), (xs - 22, z0 + 12, JASNE), (xs - 18, z0 + 4, PORC), (xs, z0, KOSC)], ym - R_BO + 1, ym + R_BO - 1)


def od_tunelu(zl):
    """Druga strona bloku, od wnętrza muszli: widzi ją pas jadący pod prąd i kamera obrócona do tyłu. Ściana wypełnia cały przekrój tunelu, trzy
    otwory mają opaski ze światłem, na zewnątrz stoją okna dyspozytorni."""
    a, h, z0, w_ = MUSZLA; y = a * .9985 * np.cos(np.linspace(0, math.pi, 33)); z = Z_PASOW + z0 + h * (1 - (np.abs(y) / a) ** w_) ** (1 / w_); T = tyl(8.0)
    g = np.array([(-Y_GL, PODLOGA - 4), (Y_GL, PODLOGA - 4), (Y_GL, zl), (-Y_GL, zl)]); b = [nisza(s * Y_BO - R_BO, s * Y_BO + R_BO, PODLOGA - 4, Z_BO, R_BO, 14) for s in (-1, 1)]
    T.plyta(np.concatenate([[(-a, PODLOGA - 8), (a, PODLOGA - 8)], np.stack([y, z], 1)]) if TUNEL_A is None else np.asarray(TUNEL_A, float), 0, KOSC, [g, *b])
    for q in (g, *b): T.pas(otwarta(q), [(-44, 0, PORC), (-44, 12, PORC), (-20, 16, MOS), (-16, 8, ZAR), (0, 6, KOSC), (0, -10, KOSC)], False, 24)
    for s in (-1, 1):
        u, v = sorted((s * 2010, s * 2560)); T.pietra(u, v, -4060, -3420, .8, 91, 9, 12, KAMIEN, 3, None if TUNEL_A is None else LUPEK); T.pas(np.array([(u, -4060), (v, -4060), (v, -3420), (u, -3420)]), [(-30, 0, PORC), (-30, 16, PORC), (-10, 18, MOS), (-6, 10, ZAR), (0, 1, KOSC)])


def postumenty():
    """Domknięcie otwartego początku tunelu pod klingami: próg podłogi muszli i cokoły pasów bocznych, które wychodzą przez portale do lica bloku.
    Górna linia to profil podłogi tunelu (y, z od osi pasów), cokół kończy się pod spodem klingi."""
    for s, pr in ((1, ((474, -646), (520, -652), (540, -660), (600, -676), (880, -690), (1180, -676), (1290, -612), (1330, -567), (1366, -522), (1400, -480), (1424, -420), (1440, -384), (1441, -326), (1660, -376), (1924, -388), (1927, -454), (1945, -466))),
                  (-1, ((474, -646), (510, -652), (530, -660), (590, -676), (880, -690), (1190, -676), (1300, -612), (1340, -562), (1368, -522), (1400, -480), (1424, -420), (1439, -390), (1446, -330), (1560, -352), (1636, -314), (1641, -384), (1656, -397), (1704, -470), (1740, -520), (1780, -570), (1850, -622), (1945, -632)))):
        p = [(s * y, Z_PASOW + z) for y, z in pr if not NA_A or y > 1250 or TUNEL_A is not None and s < 0]; przod(-4).plyta([(p[0][0], PODLOGA - 6), (p[-1][0], PODLOGA - 6), *p[::-1]][::s], 0, LUPEK)
        lo, hi = Y_BO - R_BO + 4, Y_BO + R_BO - 4; g = [(y, z) for y, z in pr if lo < y < hi]; q = np.array([(s * lo, PODLOGA - 4), (s * hi, PODLOGA - 4)] + [(s * y, Z_PASOW + z) for y, z in [(hi, np.interp(hi, *zip(*pr))), *g[::-1], (lo, np.interp(lo, *zip(*pr)))]])
        q = q if s > 0 else q[::-1]; x0 = X_PORTALU + 40; F = przod(x0); F.plyta(q, 0, PORC); F.oscieze(q, -(-4 - x0), 0, [MARMUR, KAMIEN], True, False)
        a, b = sorted((s * 1452, s * 1632)); F.pietra(a, b, PODLOGA + 40, Z_PASOW - 440, 1, 60, 8, 10, KAMIEN); F.kostka(a, b, PODLOGA + 14, PODLOGA + 22, 0, 6, ZAR)


def prog():
    """Pod portalami: masyw progu ze ślepą arkadą, konsolami i łukiem nośnym, przez który z niskiej kamery widać planetę."""
    F = przod(X_PORTALU); y = np.linspace(-W, W, 25); dol = -5250 - 900 * (np.abs(y) / W) ** 2.4; obr = np.concatenate([[(W, -4690), (-W, -4690)], np.stack([y, dol], 1)])
    F.plyta(obr, 0, KAMIEN); siec_ku([[(X_PORTALU, a, b), (X_PORTALU + 420, a, b + 60), (-10, a, b + 130), (-8, a, PODLOGA - 60)] for a, b in zip(y, dol)], TRAWERTYN, (0, 0, -1), kat=30)
    x = X_PORTALU; pr = [(x, PODLOGA + 2, KOSC), (x - 90, PODLOGA + 2, KOSC), (x - 110, PODLOGA - 8, MOS), (x - 110, PODLOGA - 26, PORC), (x - 96, PODLOGA - 60, PORC), (x - 40, PODLOGA - 90, ZAR), (x - 26, PODLOGA - 112, MARMUR), (x - 26, PODLOGA - 150, MARMUR), (x, PODLOGA - 170, MARMUR)]; listwa_y(pr, -W - 6, W + 6); [zaslep_y(pr, s * (W + 6), MARMUR, s) for s in (-1, 1)]
    for s in (-1, 1): bok(s * (W + 6), s).plyta([(x, dol[0]), (x + 420, dol[0] + 60), (-240, dol[0] + 95), (-240, -1900), (x, -1900)], 0, KAMIEN)      # boki bloku między uskokami łuku; dół po linii podniebienia progu
    # listwa łuku nośnego: oba końce ścięte pionowo równo z bokiem bloku, bo pod koniec łuk opada stromo i odsunięty profil wychodziłby poza ścianę
    pr = [(0, 0, PORC), (0, 46, PORC), (-50, 46, MOS), (-62, 40, GRA), (-62, 12, ZAR), (-84, 12, PORC), (-110, 30, PORC), (-124, 0, PORC)]; os_ = np.stack([y, dol], 1)[::-1]; P = np.stack([F.p(odsun(os_, d, False), h) for d, h, _ in pr], 1)
    for k, j, s in ((0, 1, 1), (-1, -2, -1)): t = (s * (W + 6) - P[k, :, 1]) / (P[j, :, 1] - P[k, :, 1]); P[k] += (P[j] - P[k]) * t[:, None]; wielokat(P[k], PORC, (0, s, 0))
    siec_ku(P, lambda i, j: pr[j][2], (-1, 0, 0), kat=24)
    n = 9; k = 2 * W / n
    for i in range(n):                                                       # wysokie okna hal pod torem
        c = -W + (i + .5) * k; zd = float(np.interp(max(0, abs(c) - 165), np.abs(y[12:]), dol[12:])) + 215; F.okno_w_ramie(nisza(c - 130, c + 130, zd, -4720, 130, 8), 30, 30, PORC, MOS, ZAR)
        for z in np.arange(zd + 70, -4600, 70): F.polka(c - 130, c + 130, z - 5, z + 5, 1, 13, KAMIEN)
        for a in (-44, 44): F.slupek(c + a - 5, c + a + 5, zd, -4610, 1, 16, KAMIEN)
    for i in range(n + 1): c = min(W - 26, max(-W + 26, -W + i * k)); F.kostka(c - 26, c + 26, -5080, -4440, 0, 34, MARMUR, 8); F.kostka(c - 34, c + 34, -4470, -4440, 0, 62, PORC, 8)


def ogrod():
    """Wiszący ogród na bloku portali (X −900…−60): aleje, baseny i gaje. Od kanału kończy go ściana z oknami, bo dno kanału leży 800 m niżej."""
    los = np.random.default_rng(41); x0, x1 = X_PORTALU + 30, -30.0; P = posadzka(-1900); P.prostokat(x0 - 60, x1, -W, W, .5, POSADZKA)
    T = tyl(x1); T.prostokat(-1960, 1960, DNO_KANALU - 40, -1900, 0, MARMUR)
    for i in range(12): a = -1130 + i * 2260 / 12; T.pietra(a + 22, a + 2260 / 12 - 22, -2620, -2010, .8, 87, 10, 14, KAMIEN); T.kostka(a - 14, a + 14, -2690, -1930, 0, 34, PORC, 8)
    T.kostka(-1165, 1165, -1960, -1900, 0, 44, PORC, 12); T.kostka(-1165, 1165, -1974, -1960, 0, 30, ZAR)
    for s in (-1, 1):
        for i in range(3):                                                   # trzy kwatery po każdej stronie osi, między nimi aleje
            if NA_A and i == 0: continue                                     # tu stoją jarzma klingi
            a, b = sorted((s * (170 + i * 590), s * (680 + i * 590))); P.kostka(x0 + 60, x1 - 130, a, b, 0, 9, MARMUR, 4); P.prostokat(x0 + 72, x1 - 142, a + 12, b - 12, 9.6, TRAWA); gaj(x0 + 110, x1 - 180, a + 50, b - 50, -1891, 26, 38, los)
    if NA_A: filary_szyny(); szpaler([(x0 + 24, -W + 60), (x0 + 24, W - 60)], -1900, 74, 26, los); return
    P.kostka(x0 + 80, x1 - 150, -110, 110, 0, 12, PORC, 5); P.prostokat(x0 + 96, x1 - 166, -94, 94, 12.6, WODA)
    for i in range(4): x = x0 + 170 + i * 150; slup([(kolo(x, 0, 26, 8), -1888), (kolo(x, 0, 12, 8), -1840), (kolo(x, 0, 3, 8), -1770)], lambda a, b: PORC if a == 0 else DZIENNE)
    szpaler([(x0 + 24, -W + 60), (x0 + 24, W - 60)], -1900, 74, 26, los)
    for y, dl in ((-1610, 34), (-640, 46), (-590, 26), (880, 34), (1320, 46)): wozek(X_PORTALU - 60, y, -1900, dl)      # droga obsługi na gzymsie nad ekranem
    for y in (-1130, 1120): wozek(X_PORTALU + 150, y, PODLOGA, 34, False); wozek(X_PORTALU + 240, y - 20, PODLOGA, 22, False)


def swiatla(baza):
    """Iluminacja: ościeża portali od dołu i ciepłe światło w przejazdach. Resztę robi Słońce i świecące linie."""
    def lampa(x, y, z, moc, rozm, barwa, kier): o = baza.swiatlo(x, y, z, moc, rozm, barwa, kier, na_osi=False); o.visible_glossy = False
    for y, r in ((0, 900), (-1550, 260), (1550, 260)): lampa(-300, y, -3060 if y else -2700, 1.6, (480, r), (1.0, .84, .62), (0, 0, -1))
