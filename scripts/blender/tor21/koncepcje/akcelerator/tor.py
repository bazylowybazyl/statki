# PRZĘSŁO TORU „AKCELERATOR”. Przekrój od kosmosu do planety: radiatory → galeria i szyny prądowe → jarzmo C obejmujące pas
# zewnętrzny → kriostat → szyna oporowa → stojan pasa głównego → prześwit na planetę → lekki dźwigar pasa wewnętrznego.
# Układ: X wzdłuż toru, środek przęsła na 0, Z od osi lotu. Jarzmo stoi na środku przęsła, styk w ±946 ma sam przekrój ciągły.
import math
import random
import warsztat as w
import bryly as b
from powloka import czesc
from bryly import pudlo, pasek, rura, rura_x, toczone, izolator, barierka, wygladz, Luk, graniastoslup

L = 946.0
PODZIALKA = 1892 / 12                                  # cewki stojana pasa głównego
PODZ_BOK = 1892 / 16                                   # cewki pasów bocznych
Z_SZYNY = -456.0                                       # wierzch szyn pasa głównego
Z_BOK = -258.0                                         # wierzch szyn pasów bocznych

# Jarzmo C w kształcie sierpa: (y, z) krawędzi wewnętrznej i zewnętrznej od końca pod pasem głównym, przez grzbiet od kosmosu, do nabiegunnika
# nad pasem głównym. Kamera leci osią, więc widzi je od czoła jako kolejne litery C, wpisane jedna w drugą aż po horyzont.
C = Luk([(-470, -672, -505, -786), (250, -690, 262, -915), (980, -700, 1060, -1060), (1560, -655, 1800, -1130), (1935, -455, 2430, -940), (2080, -80, 2745, -430),
         (2105, 330, 2832, 215), (2040, 730, 2752, 850), (1815, 1070, 2430, 1360), (1430, 1290, 1800, 1690), (960, 1375, 1085, 1800), (490, 1345, 430, 1700), (90, 1240, -90, 1470), (-110, 1120, -290, 1225)])
HX = 176.0                                             # połowa grubości jarzma wzdłuż toru


def zwezenie(t): return 1.0 - .42 * max(0, min(1, (t - .62) / .38)) ** 1.3 - .30 * max(0, 1 - t / .14) ** 1.4


# Uzwojenia jarzma (t od, t do, zwoje). Osłony wypełniają resztę.
UZWOJENIA = ((.150, .200, 10), (.318, .368, 11), (.452, .512, 14), (.590, .645, 13), (.718, .765, 11), (.838, .878, 9))
OSLONY = ((.012, .080), (.085, .142), (.208, .258), (.264, .310), (.376, .408), (.414, .444), (.520, .550), (.556, .582), (.653, .680), (.686, .710), (.773, .800), (.806, .830), (.886, .915))


def jarzmo():
    """Laminowany rdzeń, białe osłony na grzbiecie, sześć uzwojeń, chłodzenie, galerie i nabiegunnik."""
    z = zwezenie; hx = HX; los = random.Random(21)
    C.bryla(0, .955, (0, 24), (1, -50), -hx * .62, hx * .62, b.TYTAN, 44, 8, z)                                  # rdzeń
    C.bryla(0, .955, (0, 0), (0, 30), -hx * .56, hx * .56, b.POPIEL, 40, 0, z)                                   # lico wewnętrzne
    for s in (-1, 1):                                                                                             # pakiety blach: warstwy na czole
        for i, d in enumerate((.12, .20, .28, .36)): C.bryla(.012, .95, d, (d, 9 if i % 2 else 17), s * hx * .62, s * (hx * .665), b.POPIEL if i % 2 else b.STAL, 40, 0, z)
        C.bryla(.03, .93, (0, 7), (0, 13), s * hx * .62, s * hx * .665, b.CIEPLE, 40, 0, z)                       # ciągła lampa galerii: rysuje literę C z daleka
    for i, (t0, t1) in enumerate(OSLONY):                                                                          # osłony grzbietu
        C.bryla(t0, t1, .46, (1, 0), -hx, hx, b.BIEL if i % 5 else b.KOSC, 4, 13, z)
        C.bryla(t0 + .004, t1 - .004, (1, -5), (1, 9), -hx * .56, hx * .56, b.POPIEL, 4, 3, z)
        C.bryla(t0 + .007, t1 - .007, (1, 0), (1, 14), -hx * .20, hx * .20, w.vent, None, 0, z)
        for q in (-1, 1): C.bryla(t0 + .003, t1 - .003, (1, 8), (1, 13), q * hx * .50, q * hx * .53, b.STAL, None, 0, z)
        policzek(t0, t1, i, los)
    for (_, a), (c, _) in zip(OSLONY, OSLONY[1:]):                                                                 # kołnierze na łączeniach osłon
        if c - a < .01: C.zwoj((a + c) / 2, hx * .95, -.46 * C.grubosc(a), -7, 20, 13, b.MOSIADZ, zwez=z)
    for t0, t1, n in UZWOJENIA:
        C.bryla(t0 - .004, t1 + .004, (0, -14), (1, -4), -hx * .80, hx * .80, b.CZERN, None, 0, z)               # karkas
        C.uzwojenie(t0, t1, n, hx * .80, 14, -4, 27, b.MIEDZ, wyp=.82, zwez=z, nr=2, prof=b.OKRAGLY)
        for s in (-1, 1):                                                                                             # ściągi trzymające zwoje
            for d in (.16, .50, .84): C.bryla(t0 - .001, t1 + .001, (d, -7), (d, 7), s * hx * .97, s * hx * 1.03, b.GRAFIT, 3, 0, z)
            C.bryla(t0 - .001, t1 + .001, (1, 26), (1, 38), s * hx * .40, s * hx * .50, b.GRAFIT, 3, 0, z)
        for t in (t0 - .0035, t1 + .0035): C.zwoj(t, hx * .82, 16, 0, 20, 52, b.BIEL, zwez=z)                    # tarcze czołowe karkasu
    # nabiegunnik: pakiet blach zwrócony ku okrętowi, na nim biała pokrywa z żebrami
    C.bryla(.915, 1.0, (0, -4), (1, -10), -hx * .80, hx * .80, b.TYTAN, 5, 12, z)
    for i in range(7):
        t = .920 + i * .0112; C.bryla(t, t + .0075, (0, -16), .44, -hx * .88, hx * .88, b.POPIEL if i % 2 else b.STAL, 1, 5, z)
    C.bryla(.917, .998, .50, (1, 6), -hx * .92, hx * .92, b.BIEL, 6, 12, z)
    for i in range(5):
        t = .922 + i * .0148; C.bryla(t, t + .0125, (1, 2), (1, 12), -hx * .58, hx * .58, b.BIEL_C if i % 2 else b.KOSC, 1, 3, z)
        for s in (-1, 1): C.bryla(t, t + .0125, .56, .72, s * hx * .90, s * hx * .97, b.BIEL if i % 2 else b.BIEL_C, 1, 0, z); C.bryla(t, t + .0125, .79, .94, s * hx * .90, s * hx * .97, b.BIEL_C if i % 2 else b.BIEL, 1, 0, z)
    for s in (-1, 1): C.bryla(.918, .996, .735, .775, s * hx * .90, s * hx * .95, b.OKNA, 4, 0, z); C.bryla(.916, .998, .465, .50, s * hx * .82, s * hx * .95, b.MOSIADZ, 5, 0, z)
    C.bryla(.930, 1.0, (0, -26), (0, -14), -hx * .60, hx * .60, b.GRAFIT, 4, 5, z)
    for t, napis in ((.569, 'TN'), (.535, '21')):                                                                    # oznaczenie na grzbiecie od strony nadlatujących okrętów
        y, zz = C.p(t, .742)
        with b.ku_oku(-hx * z(t) * .985 - 13, y, zz), b.uklad(lambda x, y_, q: (x, y_ * .18, q)): w.napis(napis, 0, 0, 0, 52, b.GRAFIT, gr=1.7)
    # hel i prąd wzdłuż czoła
    for x, d, r, m in ((-hx * .80, .405, 13, b.BIEL), (-hx * .80, .325, 9, b.MOSIADZ), (hx * .80, .405, 13, b.BIEL), (hx * .80, .325, 9, b.MOSIADZ)):
        rura([(x * z(t / 60), *C.p(t / 60, d)) for t in range(12, 56)], r, m, 6)
    for i in range(22):
        t = .20 + i * .033
        if any(t0 - .008 < t < t1 + .008 for t0, t1, _ in UZWOJENIA): continue
        for s in (-1, 1): C.bryla(t - .002, t + .002, .29, .44, s * hx * .64, s * hx * .90, b.GRAFIT, 1, 0, z)
    for t in (.255, .41, .553, .683, .803, .99):                                                                    # światła pozycyjne na grzbiecie
        y, zz = C.p(t, (1, 20)); pudlo(-7, 7, y - 6, y + 6, zz - 6, zz + 9, b.CZERWONE)
    sterownia()


def policzek(t0, t1, i, los):
    """Czoła osłony: pasy płyt pancerza, między nimi dwie galerie z oknami wzdłuż łuku, przy rdzeniu mosiężna listwa i osprzęt."""
    z, hx = zwezenie, HX; n = max(2, round((t1 - t0) * C.dl / 92)); k = (t1 - t0 - .004) / n
    for s in (-1, 1):
        X = lambda f, q: (s * hx * f, s * hx * f + s * q)
        C.bryla(t0, t1, (.46, -7), (.46, 4), s * hx * .66, s * hx * 1.015, b.MOSIADZ, 4, 0, z)
        for d, g in ((.600, 34), (.815, 26)):                                                                          # galerie: wnęka, okna, próg z poręczą
            C.bryla(t0 + .001, t1 - .001, (d, -7), (d, g + 7), *X(.99, 3), b.GRAFIT, 4, 0, z)
            C.bryla(t0 + .002, t1 - .002, d, (d, g), *X(1.0, 3), b.OKNA, 4, 0, z)
            C.bryla(t0 + .001, t1 - .001, (d, -11), (d, -6), *X(.99, 14), b.POPIEL, 4, 0, z)
        for j in range(n):
            u0 = t0 + .002 + j * k; u1 = u0 + k - .0009
            C.bryla(u0, u1, (.600, 43), (.815, -14), *X(.985, 9), b.BIEL if (i + j) % 3 else b.BIEL_C, 1, 0, z)      # płyty
            C.bryla(u0, u1, (.815, 35), .965, *X(.985, 8), b.BIEL_C if (i + j) % 2 else b.BIEL, 1, 0, z)
            C.bryla(u0, u1, .490, (.600, -14), *X(.985, 8), b.KOSC if (i + j) % 4 == 1 else b.BIEL, 1, 0, z)
            if (i + j) % 3 == 0 and i not in (6, 7): C.bryla(u0 + k * .22, u0 + k * .74, .70, .735, *X(1.03, 5), w.vent, 1, 0, z)
            if (i + 2 * j) % 5 == 0: C.bryla(u0 + k * .3, u0 + k * .6, .51, .55, *X(1.03, 14), b.POPIEL, 1, 0, z)
            if (i + j) % 4 == 2: C.bryla(u0 + k * .42, u0 + k * .47, .90, .912, *X(1.02, 9), b.BIALE, 1, 0, z)


def sterownia():
    """Sterownia jarzma na wewnętrznym licu grzbietu: przeszklone piętra, pomosty i poręcze."""
    y = 2062
    pudlo(-128, 128, y - 70, y + 60, 420, 520, b.BIEL, 8); pudlo(-120, 120, y - 74, y - 68, 432, 506, b.OKNA)
    for s in (-1, 1): pudlo(s * 129 - 2, s * 129 + 2, y - 62, y + 20, 432, 506, b.OKNA)
    for zz in (412, 300, 190, 80):
        pudlo(-150, 150, y - 104 if zz > 400 else y - 20, y + 40, zz - 6, zz, b.GRAFIT); barierka(-150, 150, y - 103 if zz > 400 else y - 19, zz)
    pudlo(-118, 118, y - 82, y - 76, 513, 517, b.CIEPLE); pudlo(-9, 9, y - 14, y + 2, 80, 412, b.STAL)


def jarzmo_pole(i):
    """Świecenie w szczelinach uzwojeń i na nabiegunniku, poziom pola i."""
    m = b.POLE[i]; z = zwezenie
    for t0, t1, n in UZWOJENIA:
        k = (t1 - t0) / n
        for j in range(1, n): C.zwoj(t0 + j * k, HX * .80, 15, -3, k * C.dl * .19, 13, m, zwez=z, nr=2, prof=b.TASMA)
    for s in (-1, 1): C.bryla(.03, .93, (0, 15), (0, 31), s * HX * .66, s * HX * .70, m, 26, 0, z)                   # linia pola wzdłuż wewnętrznej krawędzi: przy okręcie C zapala się na cyjan, dalej zostaje ciepła lampa galerii
    C.bryla(.935, .998, (0, -28), (0, -23), -HX * .46, HX * .46, m, 3, 0, z)


# ══ Pas główny ══
def cewka(x, y, z, dx, dy, sz, wys, m, n=4):
    """Płaska cewka biegowa: owal o zewnętrznych połowach dx × dy, szerokość pasa miedzi sz."""
    r = min(dx, dy) * .55; pk = []
    for cx, cy, a0 in ((dx - r, dy - r, 0), (-dx + r, dy - r, 90), (-dx + r, -dy + r, 180), (dx - r, -dy + r, 270)):
        for j in range(n): a = math.radians(a0 + 90 * j / (n - 1)); pk.append((cx + r * math.cos(a), cy + r * math.sin(a), math.cos(a), math.sin(a)))
    v, f = [], []; k = 5
    for px, py, a, c in pk:
        for q, h in ((0, 0), (0, .7), (-.28, 1), (-.72, 1), (-1, .55)): v.append((x + px + a * q * sz, y + py + c * q * sz, z + wys * h))
    n = len(pk); f = [(i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + j + 1, i * k + j + 1) for i in range(n) for j in range(k - 1)]
    w.emit(v, f, m)


def stojan(tunel=False):
    """Pas główny: koryto z cewkami, dwie szyny lewitacji, lekki dźwigar od planety i ciężka szyna oporowa od kosmosu. W tunelu stoi na posadzce."""
    dno = -700 if tunel else -770
    pudlo(-L, L, -205, 205, -640, -606, b.TYTAN)
    for s in (-1, 1):
        graniastoslup([(s * 205, -640), (s * 205, -540), (s * 222, -520), (s * 250, -520), (s * 262, -560), (s * 262, -660)], -L, L, b.POPIEL)
        pasek(-L, L, s * 236, -520, 9, 5, b.MOSIADZ)
        # szyna: ciemny fundament, głowica ze stali i rowek; od zewnątrz podpory i korytko kablowe
        graniastoslup([(s * 288, -650), (s * 288, -500), (s * 304, -484), (s * 396, -484), (s * 412, -500), (s * 412, -650)], -L, L, b.GRAFIT)
        for q in (320, 380): pasek(-L, L, s * q, -484, 34, Z_SZYNY + 484, b.STAL)
        pudlo(-L, L, *sorted((s * 412, s * 420)), -556, -540, b.MIEDZ_C); pudlo(-L, L, *sorted((s * 412, s * 418)), -528, -522, b.POPIEL)
        for i in range(24): x = -L + (i + .5) * 78.83; graniastoslup([(s * 411, -650), (s * 411, -512), (s * 424, -524), (s * 440, -650)], x - 6, x + 6, b.POPIEL)
    for i in range(12):
        x = -L + (i + .5) * PODZIALKA
        cewka(x, 0, -606, 70, 178, 25, 24, b.MIEDZ_C)
        pudlo(x - 38, x + 38, -140, 140, -606, -574, b.GRAFIT, 6); pudlo(x - 31, x - 22, -122, 122, -574, -571, b.POPIEL); pudlo(x + 22, x + 31, -122, 122, -574, -571, b.POPIEL)
        for s in (-1, 1): pudlo(x - 11, x + 11, s * 192 - 13, s * 192 + 13, -606, -556, b.POPIEL, 4)               # przepusty prądowe
    # szyna oporowa: warstwy blach, trzy żyły miedzi, klamry
    graniastoslup([(462, dno), (462, -560), (492, -512), (975, -512), (988, -530), (988, dno)], -L, L, b.TYTAN)
    for y, sz, h, m in ((512, 26, 24, b.STAL), (556, 40, 15, b.POPIEL), (604, 34, 30, b.MIEDZ), (650, 34, 12, b.TYTAN), (698, 34, 30, b.MIEDZ), (744, 34, 12, b.TYTAN),
                        (792, 34, 30, b.MIEDZ), (842, 44, 15, b.POPIEL), (890, 26, 24, b.STAL), (940, 44, 12, b.TYTAN)): pasek(-L, L, y, -512, sz, h, m)
    for i in range(4):
        x = -L + (i + .5) * 473
        w.block(x, 706, -512, 34, 400, 42, b.POPIEL, 8, 7)
        for y in (512, 890): w.block(x, y, -540, 76, 40, 78, b.BIEL, 13, 9); toczone((x, y, -463), (0, 0, 1), [(0, 12), (5, 12)], b.MOSIADZ, 8)
        w.block(x, 468, dno, 60, 34, -560 - dno, b.POPIEL, 10, 10)
        for d in (-118, 118): w.block(x + d, 940, -500, 46, 30, 26, b.POPIEL, 5, 3); pudlo(x + d - 3, x + d + 3, 923, 927, -492, -480, b.BIALE)
    if not tunel:                                                                    # dźwigary pod torem
        for y, z0, sz, h, m in ((-350, -790, 120, 130, b.TYTAN), (350, -790, 120, 130, b.TYTAN), (0, -700, 90, 60, b.GRAFIT)): pudlo(-L, L, y - sz / 2, y + sz / 2, z0, z0 + h, m)
        for i in range(16): x = -L + (i + .5) * 118.25; pudlo(x - 9, x + 9, -330, 470, -672, -640, b.TYTAN)
    # brzeg od planety: smukły pomost z poręczą i przewód powrotny helu
    pudlo(-L, L, -474, -440, -506, -498, b.POPIEL); barierka(-L, L, -472, -498, krok=60); pasek(-L, L, -446, -498, 4, 3, b.CIEPLE)
    rura_x(-462, -536, 15, -L, L, b.BIEL, 10)


def stojan_pole(i):
    """Jedna cewka stojana pod polem poziomu i (środek w X = 0): blask w oknie cewki, w szczelinach, na głowicach szyn i w żyłach szyny oporowej."""
    m = b.POLE[i]; P = PODZIALKA / 2
    for q in (-15, 0, 15): b.plyta(q - 2.6, q + 2.6, -122, 122, -572, m)
    for s in (-1, 1): b.plyta(s * 75 - 3.6, s * 75 + 3.6, -150, 150, -590, m); b.plyta(-P, P, s * 147 - 3.2, s * 147 + 3.2, -583, m)      # druga para biegnie wzdłuż toru: w pędzie zostaje ostra
    if i < 3:
        for s in (-1, 1): b.plyta(-P, P, s * 350 - 9, s * 350 + 9, -474, m)
    if i < 2:
        for y in (627, 675, 721, 769): b.plyta(-P, P, y - 4, y + 4, -499.5, m)


# ══ Pasy boczne ══
def pas_boczny(strona):
    """Szyny i cewki pasa bocznego. Od planety (−1) smukły dźwigar w kształcie skrzydła, od kosmosu (1) łoże na jarzmie."""
    y0 = strona * 1550
    if strona < 0: graniastoslup([(y0 - 172, -296), (y0 - 60, -392), (y0 + 60, -392), (y0 + 172, -296), (y0 + 172, -284), (y0 - 172, -284)], -L, L, b.BIEL)
    else: graniastoslup([(y0 - 300, -330), (y0 - 210, -470), (y0 + 210, -470), (y0 + 330, -330), (y0 + 330, -284), (y0 - 300, -284)], -L, L, b.TYTAN)
    for s in (-1, 1):
        graniastoslup([(y0 + s * 92, -284), (y0 + s * 92, -274), (y0 + s * 100, -268), (y0 + s * 142, -268), (y0 + s * 150, -274), (y0 + s * 150, -284)], -L, L, b.GRAFIT)
        pasek(-L, L, y0 + s * 121, -268, 24, Z_BOK + 268, b.STAL)
        pasek(-L, L, y0 + s * 165, -284, 6, 6, b.MOSIADZ)
    for i in range(16):
        x = -L + (i + .5) * PODZ_BOK
        cewka(x, y0, -284, 50, 78, 19, 17, b.MIEDZ_C, 3); pudlo(x - 17, x + 17, y0 - 50, y0 + 50, -284, -274, b.GRAFIT)
    if strona < 0:
        for i in range(8):                                                       # żebra skrzydła i lampy pomostu
            x = -L + (i + .5) * 236.5
            graniastoslup([(y0 - 182, -298), (y0 - 62, -404), (y0 + 62, -404), (y0 + 182, -298)], x - 9, x + 9, b.TYTAN)
        pudlo(-L, L, y0 - 216, y0 - 180, -300, -294, b.POPIEL); barierka(-L, L, y0 - 215, -294, krok=48); pasek(-L, L, y0 - 184, -294, 4, 4, b.CIEPLE)
        rura_x(y0 + 190, -318, 13, -L, L, b.BIEL, 8)
    else:
        for i in range(16):
            x = -L + (i + .5) * 118.25; w.block(x, y0 + 231, -284, 26, 96, 20, b.POPIEL, 6, 5); w.block(x, y0 - 212, -284, 22, 40, 15, b.POPIEL, 6, 4)
        pasek(-L, L, y0 + 204, -284, 24, 17, b.MIEDZ); pasek(-L, L, y0 + 258, -284, 24, 17, b.MIEDZ)              # żyły oporowe pasa zewnętrznego
        pasek(-L, L, y0 - 230, -284, 14, 12, b.POPIEL)


def pas_boczny_pole(i):
    m = b.POLE[i]; P = PODZ_BOK / 2
    for q in (-9, 9): b.plyta(q - 2.4, q + 2.4, -47, 47, -271, m)
    for s in (-1, 1): b.plyta(s * 55 - 2.6, s * 55 + 2.6, -66, 66, -275, m)
    if i < 2:
        for s in (-1, 1): b.plyta(-P, P, s * 104 - 4, s * 104 + 4, -264, m)


def wspornik_planety():
    """Od końca jarzma do pasa wewnętrznego: dwie proste zastrzały w kształcie litery V, ściąg i cięgna. Między nimi widać planetę."""
    for q in (-1, 1):
        a, c = (q * 60, -462, -700), (q * 372, -1420, -408)
        P = lambda p, h, g: [(p[0] + dx * h * .5, p[1], p[2] + dz * g * .5) for dx, dz in ((-1, -1), (1, -1), (1, .4), (.5, 1), (-.5, 1), (-1, .4))]
        m = tuple((i + j) / 2 for i, j in zip(a, c)); P0, Pm, P1 = P(a, 74, 128), P((m[0], m[1], m[2] + 6), 58, 86), P(c, 44, 44)
        b.loft([P0, Pm, P1], b.BIEL)
        rura([(a[0], a[1], a[2] + 72), (m[0], m[1], m[2] + 58), (c[0], c[1], c[2] + 30)], 8, b.MIEDZ, 6)
        rura([(q * 60, -470, -664), (q * 700, -1400, -322)], 4.5, b.STAL, 6)
        w.block(q * 372, -1436, -436, 120, 74, 52, b.POPIEL, 14, 8); w.block(q * 60, -456, -790, 110, 60, 150, b.KOSC, 12, 8)
    pudlo(-206, 206, -940, -914, -590, -566, b.TYTAN); rura([(-240, -1010, -530), (240, -1010, -530)], 10, b.STAL, 6)


# ══ Strona kosmosu ══
def kriostat(krok=72, lekki=False):
    """Główny kriostat helu między pasem głównym a zewnętrznym: biała rura z kołnierzami, zaworami i pomostem na grzbiecie, po nim jeździ wagonik obsługi."""
    y, z, r = 1128, -424, 86
    pudlo(-L, L, 1010, 1240, -640, -560, b.TYTAN)
    rura_x(y, z, r, -L, L, b.BIEL_G, 40)
    pudlo(-L, L, y - 24, y + 24, z + r - 3, z + r + 4, b.POPIEL)
    for q in (-1, 1): barierka(-L, L, y + q * 23, z + r + 4, krok=krok)
    for i in range(8):
        x = -L + (i + .5) * 236.5
        for d in (-11, 11):
            if not lekki or i % 2: toczone((x + d - 5, y, z), (1, 0, 0), [(0, 101), (10, 101)], b.MOSIADZ if i % 4 == 1 else b.POPIEL, 28)
        for q in (-1, 1): pudlo(x - 16, x + 16, y + q * 80 - 10, y + q * 80 + 10, -560, z, b.TYTAN)
        if i % 4 == 1:                                                             # zawór z siłownikiem i odejściem do szyny oporowej
            toczone((x + 62, y, z + r - 6), (0, 0, 1), [(0, 28), (22, 28), (22, 15), (46, 15), (46, 23), (56, 23), (61, 16)], b.BIEL_G, 14); toczone((x + 62, y, z + r + 55), (0, 0, 1), [(0, 7), (20, 7)], b.MOSIADZ, 8)
            rura(wygladz([(x + 62, y - 70, z + 8), (x + 62, 1024, z + 8), (x + 62, 1024, -520), (x + 62, 984, -520)], 22), 10, b.POPIEL, 8)
    x = 330; w.block(x, y, z + r + 7, 58, 40, 24, b.BIEL, 9, 5); pudlo(x - 24, x + 24, y - 21, y + 21, z + r + 16, z + r + 25, b.OKNA); pudlo(x - 30, x - 28, y - 12, y + 12, z + r + 12, z + r + 15, b.CZERWONE); pudlo(x + 28, x + 30, y - 12, y + 12, z + r + 12, z + r + 15, b.BIALE)
    for q in (0, 1): pasek(-L, L, 1022 + q * 10, -560, 6, 22 - q * 8, b.MIEDZ_C if q else b.POPIEL)              # korytka kablowe przy rurze
    pasek(-L, L, 1231, -560, 9, 60, b.POPIEL)


def rozdzielnia(dach=True):
    """Skarpa z pięcioma szynami prądowymi na izolatorach, nad nią galeria z oknami, na dachu zbiorniki helu."""
    a, c = (1908, -300), (2338, 62); dl = math.dist(a, c); ey, ez = (c[0] - a[0]) / dl, (c[1] - a[1]) / dl; ny, nz = -ez, ey
    P = lambda s, h: (a[0] + ey * s * dl + ny * h, a[1] + ez * s * dl + nz * h)
    graniastoslup([P(0, 0), P(1, 0), (2338, -120), (2100, -420), (1896, -420)], -L, L, b.GRAFIT)
    for s in (.02, .98): q = P(s, 0); graniastoslup([P(s - .02, 0), P(s + .02, 0), P(s + .02, 9), P(s - .02, 9)], -L, L, b.MOSIADZ)
    for s, k, m, h in ((.12, .062, b.MIEDZ, 1), (.27, .022, b.BIEL, .7), (.42, .062, b.MIEDZ, 1), (.57, .022, b.BIEL, .7), (.72, .062, b.MIEDZ, 1), (.88, .034, b.MOSIADZ, .6)):
        graniastoslup([P(s - k, 40), P(s + k, 40), P(s + k, 40 + 26 * h), P(s + k * .62, 40 + 38 * h), P(s - k * .62, 40 + 38 * h), P(s - k, 40 + 26 * h)], -L, L, m)
        for i in range(4):
            x = -L + (i + .5) * 473
            if k > .05:
                for d in (-22, 22): izolator((x + d, *P(s, 0)), (0, ny, nz), 42, 17, b.BIEL, 2, 8)
                graniastoslup([P(s - k * 1.18, 36), P(s + k * 1.18, 36), P(s + k * 1.18, 86), P(s - k * 1.18, 86)], x - 8, x + 8, b.TYTAN)
            else: graniastoslup([P(s - k, 0), P(s + k, 0), P(s + k, 42), P(s - k, 42)], x - 6, x + 6, b.TYTAN)
    # galeria: dwa pasy okien między białymi gzymsami, pilastry co 118 m
    graniastoslup([(2330, -420), (2330, 236), (2352, 252), (2590, 252), (2610, 236), (2610, -420)], -L, L, b.POPIEL)
    pudlo(-L, L, 2316, 2334, 62, 88, b.BIEL); pudlo(-L, L, 2318, 2334, 142, 156, b.BIEL); pudlo(-L, L, 2304, 2340, 222, 246, b.BIEL)
    pudlo(-L, L, 2325, 2331, 92, 140, b.OKNA); pudlo(-L, L, 2325, 2331, 160, 218, b.OKNA)
    pudlo(-L, L, 2300, 2316, 84, 88, b.GRAFIT); barierka(-L, L, 2301, 88, krok=59)
    pudlo(-L, L, 2305, 2309, 217, 221, b.CIEPLE)
    for i in range(16):
        x = -L + (i + .5) * 118.25; pudlo(x - 7, x + 7, 2312, 2334, 62, 236, b.KOSC if i % 4 else b.MOSIADZ)
    if not dach: return
    los = random.Random(5)
    for s in (-1, 1):                                                              # dach: zbiorniki helu, sprężarki, przewody
        for q in range(3):
            x = s * (330 + q * 205); r = 46
            toczone((x - 88, 2400, 318), (1, 0, 0), [(0, 16), (8, 32), (24, r), (152, r), (168, 32), (176, 16)], b.BIEL_G, 16)
            for d in (-48, 48): pudlo(x + d - 8, x + d + 8, 2362, 2438, 252, 306, b.TYTAN)
            for d in (-30, 30): toczone((x + d - 5, 2400, 318), (1, 0, 0), [(0, r + 5), (10, r + 5)], b.MOSIADZ, 16)
            rura(wygladz([(x, 2400, 362), (x, 2400, 384), (x, 2520, 384), (x, 2520, 252)], 18), 9, b.MOSIADZ, 6)
        for q in range(5):
            x = s * (300 + q * 128 + los.uniform(-16, 16)); h = los.choice((26, 38, 54)); sz = los.uniform(60, 96)
            w.block(x, 2535, 252, sz, 86, h, los.choice((b.POPIEL, b.BIEL_C, b.KOSC)), 8, 5); w.block(x, 2535, 252 + h, sz * .6, 50, 4, w.vent)
    rura_x(2470, 268, 15, -L, L, b.BIEL, 8)


def radiatory():
    """Ściana od kosmosu: ciężki pas nośny i cztery piętra płyt radiatora, które biegną wzdłuż toru."""
    graniastoslup([(2560, -640), (2600, -420), (2610, 60), (2700, 60), (2760, -60), (2760, -520), (2680, -660)], -L, L, b.TYTAN)
    graniastoslup([(1900, -640), (1900, -560), (2560, -520), (2680, -660), (2560, -740), (2100, -740)], -L, L, b.GRAFIT)
    for z in (-500, -372, -244, -116):                                            # płyty radiatora pochylone ku pustce, każda z dwoma kolektorami
        graniastoslup([(2752, z), (2752, z + 8), (2880, z + 86), (2884, z + 80)], -L, L, b.BIEL_C)
        rura_x(2756, z + 4, 11, -L, L, b.MIEDZ, 8); rura_x(2882, z + 84, 7, -L, L, b.BIEL, 8)
    for i in range(8):
        x = -L + (i + .5) * 236.5
        for z in (-500, -372, -244, -116): graniastoslup([(2750, z - 26), (2750, z + 1), (2874, z + 78), (2874, z + 68)], x - 5, x + 5, b.TYTAN)
        pudlo(x - 13, x + 13, 2700, 2756, -540, 20, b.POPIEL, 6)
    pasek(-L, L, 2655, 60, 60, 26, b.MIEDZ); pasek(-L, L, 2720, 30, 18, 30, b.BIEL)
    pudlo(-L, L, 2566, 2600, 66, 120, b.OKNA); barierka(-L, L, 2606, 252, krok=60)


def przekroj():
    stojan(); pas_boczny(-1); pas_boczny(1); kriostat(); rozdzielnia(); radiatory()


def przeslo(z_jarzmem=True):
    przekroj(); wspornik_planety()
    if z_jarzmem: jarzmo()
    else: zasilanie()
    return czesc('Akcelerator · przęsło ' + ('z jarzmem' if z_jarzmem else 'zasilania'), 'przeslo')


def wyroznione():
    """Przęsło wyróżnione: węzeł zasilania z pierścieniowym magazynem prądu, wieżami chłodni, sterownią i lądowiskiem."""
    przekroj(); wspornik_planety(); wezel()
    return czesc('Akcelerator · węzeł zasilania', 'wyroznione')


def wezel():
    y = 2470
    w.drum(0, y, 252, 300, 40, b.POPIEL, 32); w.drum(0, y, 292, 178, 560, b.BIEL, 32)                              # wieża magazynu
    for z in (330, 470, 700, 810): toczone((0, y, z), (0, 0, 1), [(0, 184), (5, 190), (15, 190), (20, 184)], b.MOSIADZ, 32)
    for z in (356, 398, 726, 764): toczone((0, y, z), (0, 0, 1), [(0, 181), (30, 181)], b.OKNA, 32)
    toczone((0, y, 852), (0, 0, 1), [(0, 196), (16, 206), (34, 196), (90, 120), (112, 60)], b.BIEL, 32); toczone((0, y, 964), (0, 0, 1), [(0, 30), (120, 22), (124, 5), (260, 3)], b.STAL, 10)
    pudlo(-6, 6, y - 6, y + 6, 1222, 1236, b.CZERWONE)
    R, r, zt = 300, 58, 584                                                                                        # pierścień magazynu: miedź na przemian z białymi osłonami
    n = 48
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + (1 if i % 6 in (0, 1) else .78)) / n; osl = i % 6 in (0, 1); q = r + (14 if osl else 0); p = []
        for a in (a0, a1): p.append([((R + q * math.cos(t)) * math.cos(a), y + (R + q * math.cos(t)) * math.sin(a), zt + q * math.sin(t)) for t in [2 * math.pi * (j + .5) / 12 for j in range(12)]])
        b.loft(p, b.BIEL if osl else b.MIEDZ if i % 3 else b.MIEDZ_J)
    for i in range(8):
        a = 2 * math.pi * (i + .5) / 8; c, s = math.cos(a), math.sin(a)
        rura([(290 * c, y + 290 * s, 292), (290 * c, y + 290 * s, zt - 50)], 16, b.TYTAN, 8); rura([(176 * c, y + 176 * s, zt), (250 * c, y + 250 * s, zt)], 20, b.STAL, 8)
    for s in (-1, 1):                                                                                                # chłodnie i przepusty po bokach
        for k, (x, rr, h) in enumerate(((s * 480, 96, 420), (s * 690, 78, 330))):
            w.drum(x, 2452, 252, rr, h, b.BIEL, 24); toczone((x, 2452, 252 + h), (0, 0, 1), [(0, rr + 8), (14, rr + 14), (26, rr + 8), (60, rr * .5)], b.POPIEL, 24)
            for z in range(300, 252 + h - 20, 70): toczone((x, 2452, z), (0, 0, 1), [(0, rr + 1), (3, rr + 6), (11, rr + 6), (14, rr + 1)], b.MOSIADZ if (z // 70) % 2 else b.BIEL_C, 24)
            pudlo(x - 16, x + 16, 2452 - rr - 6, 2452 - rr + 10, 270, 252 + h - 14, b.OKNA)
            rura(wygladz([(x, 2452, 252 + h + 50), (x, 2452, 252 + h + 110), (x - s * (200 - k * 10), 2452, 252 + h + 110)], 50, 5), 17, b.MIEDZ, 10)
        for x in (838, 890):
            b.izolator_wn((s * x, 2430, 252), (0, 0, 1), 220, 38); toczone((s * x, 2430, 472), (0, 0, 1), [(0, 22), (8, 42), (20, 48), (32, 42), (40, 20)], b.MOSIADZ, 12)
            rura(wygladz([(s * x, 2430, 500), (s * x, 2270, 500), (s * x, 2160, 40)], 60, 5), 13, b.MIEDZ, 8)
        # lądowisko z promem obsługi
        w.block(s * 300, 2790, 232, 330, 190, 20, b.POPIEL, 40, 6); pudlo(s * 300 - 120, s * 300 + 120, 2718, 2722, 252, 254, b.BURSZTYN); pudlo(s * 300 - 120, s * 300 + 120, 2858, 2862, 252, 254, b.BURSZTYN)
        b.loft([[(s * 300 + dx, 2790 + q * h, 268 + v * h * .5) for q, v in ((-1, -1), (1, -1), (1, .4), (.5, 1), (-.5, 1), (-1, .4))] for dx, h in ((-48, 13), (-30, 20), (26, 20), (52, 7))], b.BIEL)
        rura([(s * 300, 2700, 80), (s * 300, 2790, 232)], 18, b.TYTAN, 8)
    w.block(0, 2316, 252, 420, 60, 120, b.BIEL, 18, 10); pudlo(-190, 190, 2282, 2288, 268, 352, b.OKNA); pudlo(-206, 206, 2272, 2290, 262, 268, b.POPIEL)          # sterownia nad torem
    w.block(0, 2166, 300, 500, 20, 74, b.GRAFIT, 6, 4); pudlo(-200, 200, 2170, 2200, 282, 300, b.POPIEL)
    with b.uklad(lambda x, y_, z: (-x, 2155 - y_, z)): w.napis('PLANETA 21', 0, 0, 337, 42, w.enamel)


def zasilanie():
    """Przęsło między jarzmami: na dachu rozdzielni przepusty wysokiego napięcia, z których prąd schodzi do szyn."""
    for x in (-150, 0, 150):
        w.block(x, 2430, 252, 96, 96, 40, b.POPIEL, 14, 8)
        b.izolator_wn((x, 2430, 292), (0, 0, 1), 250, 46)
        toczone((x, 2430, 542), (0, 0, 1), [(0, 26), (10, 52), (26, 60), (42, 52), (52, 26), (70, 14)], b.MOSIADZ, 14)
        rura(wygladz([(x, 2430, 590), (x, 2250, 590), (x, 2160, 40)], 60, 5), 15, b.MIEDZ, 8)
    rura_x(2430, 600, 13, -170, 170, b.MIEDZ, 8)


def pole_czesc(f, nazwa, rodzaj):
    wyn = []
    for i in range(len(b.POLE)):
        f(i); wyn.append(czesc(f'Akcelerator · {nazwa} {i}', rodzaj))
    return wyn
