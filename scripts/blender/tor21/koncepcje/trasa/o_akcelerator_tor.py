# PAS FABRYCZNY, KONSTRUKCJA TORU: przeniesiona z koncepcji „Akcelerator” (jarzmo C, szyny prądowe, rurociąg helu, rozdzielnia z galerią,
# radiatory, przepusty wysokiego napięcia, węzeł zasilania) i dopasowana do kling „Struny”. Własnych szyn i cewek jazdy tu nie ma.
#   przekroj()          wszystko, co biegnie przez całe przęsło (na styku X = ±946 zawsze to samo)
#   jarzmo(), pole(i)   litera C obejmująca klingi i jej światło przy okręcie
#   dzwigar(x)          wspornik przęsła bez jarzma: od brzucha klingi głównej, pod klingą zewnętrzną, do rozdzielni
#   wspornik_planety()  dwa smukłe, ciemne zastrzały pasa wewnętrznego
#   zasilanie(), wezel() to, co stoi na dachu rozdzielni w koncepcji wyjściowej
# Osie przęsła: X kierunek lotu, Y od planety, Z od osi lotu.
import math
import random
import warsztat as w
import szyny
import o_akcelerator_bryly as b
from o_akcelerator_bryly import pudlo, pasek, rura, rura_x, toczone, izolator, barierka, wygladz, Luk, graniastoslup

L = 946.0
D = 252.0                                              # wierzch placu, na którym stoją zakłady
Y_PLACU = (2338.0, 2884.0)                             # plac od galerii do krawędzi od kosmosu
SREBRO = w.nowy_kolor('AF • stal rusztu', (.105, .122, .138))         # wsporniki nad planetą i pod prześwitem: ciemne, w pędzie nie robią białych płatów
LICO = w.nowy_kolor('AF • lico wspornika', (.20, .222, .238))

# Jarzmo C: (y, z) krawędzi wewnętrznej i zewnętrznej. Dolne ramię leży 6–13 m w brzuchu klingi głównej (szyny.KOTWY: brzuch_planeta, brzuch_srodek,
# brzuch_kosmos), dalej krzywa jest taka jak w koncepcji: grzbiet od kosmosu i nabiegunnik nad pasem głównym, otwarcie na planetę.
C = Luk([(-400, -604, -470, -730), (-60, -688, -90, -872), (330, -832, 340, -1010), (680, -826, 700, -1075), (1080, -765, 1180, -1115), (1560, -655, 1800, -1130), (1935, -455, 2430, -940), (2080, -80, 2745, -430),
         (2105, 330, 2832, 215), (2040, 730, 2752, 850), (1815, 1070, 2430, 1360), (1430, 1290, 1800, 1690), (960, 1375, 1085, 1800), (490, 1345, 430, 1700), (90, 1240, -90, 1470), (-110, 1120, -290, 1225)])
HX = 176.0                                             # połowa grubości jarzma wzdłuż toru


def zwezenie(t): return 1.0 - .42 * max(0, min(1, (t - .62) / .38)) ** 1.3 - .30 * max(0, 1 - t / .14) ** 1.4


# Uzwojenia jarzma (t od, t do, zwoje) i osłony. Drugie uzwojenie krótsze niż w koncepcji: obok niego stoją siodła klingi zewnętrznej.
UZWOJENIA = ((.150, .200, 9), (.316, .350, 8), (.452, .512, 14), (.590, .645, 13), (.718, .765, 11), (.838, .878, 9))
OSLONY = ((.012, .080), (.085, .142), (.208, .258), (.264, .310), (.358, .408), (.414, .444), (.520, .550), (.556, .582), (.653, .680), (.686, .710), (.773, .800), (.806, .830), (.886, .915))


def jarzmo():
    """Laminowany rdzeń, białe osłony na grzbiecie, sześć uzwojeń, chłodzenie, galerie i nabiegunnik."""
    z = zwezenie; hx = HX; los = random.Random(21)
    C.bryla(0, .955, (0, 24), (1, -50), -hx * .62, hx * .62, b.TYTAN, 40, 8, z)                                  # rdzeń
    C.bryla(0, .955, (0, 0), (0, 30), -hx * .56, hx * .56, b.POPIEL, 36, 0, z)                                   # lico wewnętrzne
    for s in (-1, 1):                                                                                             # pakiety blach: warstwy na czole
        for i, d in enumerate((.12, .20, .28, .36)): C.bryla(.10, .95, d, (d, 9 if i % 2 else 17), s * hx * .62, s * (hx * .665), b.POPIEL if i % 2 else b.STAL, 34, 0, z, i == 0)
        C.bryla(.17, .93, (0, 7), (0, 13), s * hx * .62, s * hx * .665, b.CIEPLE, 34, 0, z)                       # ciągła lampa galerii: rysuje literę C z daleka
    for i, (t0, t1) in enumerate(OSLONY):                                                                          # osłony grzbietu
        spod = i < 4                                                                                               # dolne ramię: okręt widzi z niego tylko lico, więc bez drobiazgu od spodu
        C.bryla(t0, t1, .46, (1, 0), -hx, hx, b.BIEL if i % 5 else b.KOSC, 3, 13, z)
        if not spod:
            C.bryla(t0 + .004, t1 - .004, (1, -5), (1, 9), -hx * .56, hx * .56, b.POPIEL, 3, 3, z, dol=False)
            C.bryla(t0 + .007, t1 - .007, (1, 0), (1, 14), -hx * .20, hx * .20, w.vent, 2, 0, z, dol=False)
            for q in (-1, 1): C.bryla(t0 + .003, t1 - .003, (1, 8), (1, 13), q * hx * .50, q * hx * .53, b.STAL, 2, 0, z, dol=False)
        policzek(t0, t1, i, los)
    for (_, a), (c, _) in zip(OSLONY, OSLONY[1:]):                                                                 # kołnierze na łączeniach osłon
        if c - a < .01: C.zwoj((a + c) / 2, hx * .95, -.46 * C.grubosc(a), -7, 20, 13, b.MOSIADZ, zwez=z, dno=True)
    for t0, t1, n in UZWOJENIA:
        C.bryla(t0 - .004, t1 + .004, (0, -14), (1, -4), -hx * .80, hx * .80, b.CZERN, None, 0, z)               # karkas
        C.uzwojenie(t0, t1, n, hx * .80, 14, -4, 27, b.MIEDZ, wyp=.82, zwez=z, nr=2, prof=b.OKRAGLY)
        for s in (-1, 1):                                                                                             # ściągi trzymające zwoje
            for d in (.16, .50, .84): C.bryla(t0 - .001, t1 + .001, (d, -7), (d, 7), s * hx * .97, s * hx * 1.03, b.GRAFIT, 2, 0, z)
            C.bryla(t0 - .001, t1 + .001, (1, 26), (1, 38), s * hx * .40, s * hx * .50, b.GRAFIT, 2, 0, z)
        for t in (t0 - .0035, t1 + .0035): C.zwoj(t, hx * .82, 16, 0, 20, 52, b.BIEL, zwez=z, dno=True)                    # tarcze czołowe karkasu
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
        rura([(x * z(t / 60), *C.p(t / 60, d)) for t in range(12, 56, 2)], r, m, 6)
    for i in range(22):
        t = .20 + i * .033
        if any(t0 - .008 < t < t1 + .008 for t0, t1, _ in UZWOJENIA): continue
        for s in (-1, 1): C.bryla(t - .002, t + .002, .29, .44, s * hx * .64, s * hx * .90, b.GRAFIT, 1, 0, z)
    for t in (.41, .553, .683, .803, .99):                                                                          # światła pozycyjne na grzbiecie
        y, zz = C.p(t, (1, 20)); pudlo(-7, 7, y - 6, y + 6, zz - 6, zz + 9, b.CZERWONE)
    siodla(); sterownia()


def policzek(t0, t1, i, los):
    """Czoła osłony: pasy płyt pancerza, między nimi dwie galerie z oknami wzdłuż łuku, przy rdzeniu mosiężna listwa i osprzęt."""
    z, hx = zwezenie, HX; n = max(2, round((t1 - t0) * C.dl / 92)); k = (t1 - t0 - .004) / n
    for s in (-1, 1):
        X = lambda f, q: (s * hx * f, s * hx * f + s * q)
        C.bryla(t0, t1, (.46, -7), (.46, 4), s * hx * .66, s * hx * 1.015, b.MOSIADZ, 3, 0, z, False)
        for d, g in ((.600, 34), (.815, 26)):                                                                          # galerie: wnęka, okna, próg z poręczą
            C.bryla(t0 + .001, t1 - .001, (d, -7), (d, g + 7), *X(.99, 3), b.GRAFIT, 3, 0, z, False)
            C.bryla(t0 + .002, t1 - .002, d, (d, g), *X(1.0, 3), b.OKNA, 3, 0, z, False)
            C.bryla(t0 + .001, t1 - .001, (d, -11), (d, -6), *X(.99, 14), b.POPIEL, 3, 0, z, False)
        if i < 4: continue                                                                                             # dolne ramię: płyty zlane w jeden pas
        for j in range(n):
            u0 = t0 + .002 + j * k; u1 = u0 + k - .0009
            C.bryla(u0, u1, (.600, 43), (.815, -14), *X(.985, 9), b.BIEL if (i + j) % 3 else b.BIEL_C, 1, 0, z, False)      # płyty
            C.bryla(u0, u1, (.815, 35), .965, *X(.985, 8), b.BIEL_C if (i + j) % 2 else b.BIEL, 1, 0, z, False)
            C.bryla(u0, u1, .490, (.600, -14), *X(.985, 8), b.KOSC if (i + j) % 4 == 1 else b.BIEL, 1, 0, z, False)
            if (i + j) % 3 == 0 and i not in (6, 7): C.bryla(u0 + k * .22, u0 + k * .74, .70, .735, *X(1.03, 5), w.vent, 1, 0, z, False)
            if (i + 2 * j) % 5 == 0: C.bryla(u0 + k * .3, u0 + k * .6, .51, .55, *X(1.03, 14), b.POPIEL, 1, 0, z, False)
            if (i + j) % 4 == 2: C.bryla(u0 + k * .42, u0 + k * .47, .90, .912, *X(1.02, 9), b.BIALE, 1, 0, z, False)


def siodla():
    """Uchwyty, którymi jarzmo trzyma klingę zewnętrzną: łoże pod szczeliną cewek (zewn_spod), stopa pod szyną oporową i szczęka na jej licu.
    Klinga główna leży wprost na dolnym ramieniu. Każda stopa wchodzi 8–12 m w poszycie klingi."""
    for x0, x1 in ((-126, -84), (-21, 21), (84, 126)):
        graniastoslup([(1432, -694), (1452, -560), (1482, -336), (1600, -366), (1628, -560), (1652, -640)], x0, x1, b.POPIEL, 6)
        graniastoslup([(1846, -536), (1852, -420), (1906, -412), (1938, -462)], x0, x1, b.POPIEL, 5)
        graniastoslup([(1958, -268), (1962, -344), (1996, -412), (2066, -300), (2058, -196), (2000, -204)], x0, x1, b.BIEL, 6)
    pudlo(-132, 132, 1486, 1596, -372, -352, b.MOSIADZ); pudlo(-132, 132, 1852, 1908, -434, -424, b.MOSIADZ); pudlo(-130, 130, 1966, 1984, -338, -272, b.MOSIADZ, 0)      # mosiężne płyty łożysk
    pudlo(-118, 118, 1462, 1622, -566, -548, b.TYTAN)
    for x in (-52, 52): toczone((x, 1540, -640), (0, 0, 1), [(0, 22), (120, 22), (122, 14), (268, 14)], b.STAL, 10); toczone((x, 1540, -566), (0, 0, 1), [(0, 26), (18, 26)], b.MOSIADZ, 10)      # tłumiki


def sterownia():
    """Sterownia jarzma na wewnętrznym licu grzbietu: przeszklone piętra, pomosty i poręcze."""
    y = 2062
    pudlo(-128, 128, y - 70, y + 60, 420, 520, b.BIEL, 8); pudlo(-120, 120, y - 74, y - 68, 432, 506, b.OKNA)
    for s in (-1, 1): pudlo(s * 129 - 2, s * 129 + 2, y - 62, y + 20, 432, 506, b.OKNA)
    for zz in (412, 300, 190, 80):
        pudlo(-150, 150, y - 104 if zz > 400 else y - 20, y + 40, zz - 6, zz, b.GRAFIT); barierka(-150, 150, y - 103 if zz > 400 else y - 19, zz)
    pudlo(-118, 118, y - 82, y - 76, 513, 517, b.CIEPLE); pudlo(-9, 9, y - 14, y + 2, 80, 412, b.STAL)


def pole(i):
    """Świecenie w szczelinach uzwojeń, na wewnętrznej krawędzi i na nabiegunniku, poziom pola i."""
    m = b.POLE[i]; z = zwezenie
    for t0, t1, n in UZWOJENIA:
        k = (t1 - t0) / n
        for j in range(1, n): C.zwoj(t0 + j * k, HX * .80, 15, -3, k * C.dl * .19, 13, m, zwez=z, nr=2, prof=b.TASMA)
    for s in (-1, 1): C.bryla(.17, .93, (0, 15), (0, 31), s * HX * .66, s * HX * .70, m, 24, 0, z, False)                   # linia pola wzdłuż wewnętrznej krawędzi: przy okręcie C zapala się na cyjan, dalej zostaje ciepła lampa galerii
    C.bryla(.935, .984, (0, -28), (0, -23), -HX * .46, HX * .46, m, 3, 0, z)


# ══ Wsporniki ══
# Dźwigar przęsła bez jarzma: brzuch klingi głównej → prześwit → klinga zewnętrzna z szyną oporową → rozdzielnia. (y, z) górnej i dolnej krawędzi.
DZWIGAR = Luk([(-20, -702, -70, -770), (330, -831, 345, -935), (700, -782, 745, -925), (1120, -628, 1200, -822), (1520, -346, 1650, -672), (1790, -419, 1905, -668), (2040, -470, 2190, -702), (2550, -560, 2600, -742)])


def dzwigar(x):
    """Wysoki, wąski dźwigar skrzynkowy z otworami: z góry widać cienką linię, więc prześwit zostaje otwarty."""
    G = DZWIGAR
    G.bryla(0, 1, (0, 0), (0, 16), x - 27, x + 27, LICO, 22); G.bryla(0, 1, (1, -16), (1, 0), x - 27, x + 27, SREBRO, 18)
    n = 11
    for i in range(n):                                                                 # ścianka z otworami: słupki i pola co drugie pełne
        t0 = .02 + i * .96 / n; t1 = t0 + .96 / n; G.bryla(t0, t0 + .020, (0, 10), (1, -10), x - 20, x + 20, LICO, 1)
        if i in (0, 1, 6, 7, 8): G.bryla(t0, t1, (0, 10), (1, -10), x - 8, x + 8, SREBRO, 2)
        else: a, c = G.p(t0 + .02, (0, 14)), G.p(t1, (1, -14)); rura([(x, *a), (x, *c)], 9, SREBRO, 4)
    rura([(x - 33, *G.p(t / 20, (0, 6))) for t in range(4, 20)], 7, b.MIEDZ, 6)           # miedziany kabel: tędy idzie prąd z rozdzielni do cewek
    for y in (1540, 1868): w.block(x, y, szyny.brzeg('zewnetrzna', y)[0] - 14, 86, 78, 26, b.MOSIADZ, 10, 0)      # łożyska pod klingą zewnętrzną
    w.block(x, 330, -858, 96, 150, 34, LICO, 20, 0)
    for s in (-1, 1): graniastoslup([(Y_HELU - 26, -500), (Y_HELU + 26, -500), (Y_HELU + 58, -626), (Y_HELU - 58, -682)], x + s * 24 - 6, x + s * 24 + 6, SREBRO)


def wspornik_planety():
    """Od brzucha klingi głównej do klingi wewnętrznej: dwa zastrzały w literę V, ściąg i cięgna. Wysokie i cienkie, ciemne, z miedzianym kablem na grzbiecie."""
    for q in (-1, 1):
        G = Luk([(-30, -704, 0, -770), (-300, -648, -292, -752), (-720, -604, -742, -690), (-1160, -486, -1184, -546), (-1575, -346, -1600, -384)], 8)
        X = lambda t: q * (64 + 316 * t ** 1.15); n = 10
        for i in range(n):                                                             # łamany w planie: każdy odcinek przesunięty wzdłuż X
            t0, t1 = i / n, (i + 1) / n; xa, xb = X(t0), X(t1); r = 17 - 7 * (t0 + t1) / 2
            P = lambda t, d, x: (x, *G.p(t, d))
            for d0, d1, g, m in (((0, 0), (0, 9), r, LICO), ((1, -9), (1, 0), r, SREBRO), ((0, 9), (1, -9), 5, SREBRO)):
                if d0 == (0, 9) and i in (3, 4, 5, 6, 7): continue
                b.loft([[P(t0, d0, xa - g), P(t0, d1, xa - g), P(t0, d1, xa + g), P(t0, d0, xa + g)], [P(t1, d0, xb - g), P(t1, d1, xb - g), P(t1, d1, xb + g), P(t1, d0, xb + g)]], m, True)
            if 3 <= i <= 7: rura([P(t0, (0, 6), xa), P(t1, (1, -6), xb)], 5, SREBRO, 4)
        rura([(X(t / 10), *G.p(t / 10, (0, -7))) for t in range(3, 11)], 6, b.MIEDZ_C, 6)
        rura([(X(.12), -200, -690), (q * 690, -1548, -340)], 3.6, SREBRO, 5)
        w.block(X(.98), -1556, -386, 92, 66, 34, LICO, 12, 6); w.block(X(0) * 1.05, -78, -746, 96, 74, 66, LICO, 12, 0)


# ══ Rurociąg helu w prześwicie od kosmosu ══
Y_HELU, Z_HELU, R_HELU = 1092.0, -440.0, 52.0      # poza skrajnią pasa głównego (Y 1000) i zewnętrznego (Y 1250)


def rurociag():
    """Główny przewód helu: jedna biała rura w prześwicie, niebo widać po obu jej stronach, kołnierze, zawory, pomost na grzbiecie i wagonik obsługi."""
    y, z, r = Y_HELU, Z_HELU, R_HELU
    rura_x(y, z, r, -L, L, b.BIEL_G, 28)
    pudlo(-L, L, y - 17, y + 17, z + r - 3, z + r + 3, b.POPIEL)
    for q in (-1, 1): barierka(-L, L, y + q * 16, z + r + 3, krok=86)
    for i in range(8):
        x = -L + (i + .5) * 236.5
        for d in (-9, 9): toczone((x + d - 4, y, z), (1, 0, 0), [(0, r + 10), (8, r + 10)], b.MOSIADZ if i % 4 == 1 else b.POPIEL, 20)
        if i % 4 == 1:                                                             # zawór z siłownikiem
            toczone((x + 52, y, z + r - 6), (0, 0, 1), [(0, 22), (18, 22), (18, 12), (38, 12), (38, 18), (46, 18), (50, 12)], b.BIEL_G, 12); toczone((x + 52, y, z + r + 44), (0, 0, 1), [(0, 6), (16, 6)], b.MOSIADZ, 8)
    x = 330; w.block(x, y, z + r + 5, 50, 30, 20, b.BIEL, 8, 4); pudlo(x - 20, x + 20, y - 15.6, y + 15.6, z + r + 13, z + r + 21, b.OKNA); pudlo(x - 27, x - 25, y - 10, y + 10, z + r + 10, z + r + 13, b.CZERWONE); pudlo(x + 25, x + 27, y - 10, y + 10, z + r + 10, z + r + 13, b.BIALE)


def podpora_helu():
    """Na przęśle z jarzmem rurę niesie dolne ramię C."""
    for x in (-70, 70): graniastoslup([(Y_HELU - 30, -484), (Y_HELU + 30, -484), (Y_HELU + 74, -762), (Y_HELU - 74, -790)], x - 9, x + 9, b.POPIEL)
    pudlo(-92, 92, Y_HELU - 62, Y_HELU + 62, -504, -490, b.TYTAN, 4)


# ══ Strona kosmosu ══
def rozdzielnia():
    """Skarpa z szynami prądowymi na izolatorach, oparta o lico szyny oporowej, nad nią galeria z oknami."""
    a, c = (2036, -226), (2338, 62); dl = math.dist(a, c); ey, ez = (c[0] - a[0]) / dl, (c[1] - a[1]) / dl; ny, nz = -ez, ey
    P = lambda s, h: (a[0] + ey * s * dl + ny * h, a[1] + ez * s * dl + nz * h)
    graniastoslup([P(0, 0), P(1, 0), (2338, -120), (2130, -440), (2016, -440), (2016, -250)], -L, L, b.GRAFIT)
    for i in range(8): x = -L + (i + .5) * 236.5; pudlo(x - 15, x + 15, 1962, 2022, -336, -286, b.POPIEL, 5); pudlo(x - 19, x + 19, 1964, 1982, -342, -278, b.MOSIADZ)      # wsporniki oparte o lico szyny oporowej
    pudlo(-L, L, 2008, 2024, -262, -250, b.MOSIADZ)
    for s, k, m, h in ((.14, .083, b.MIEDZ, 1), (.295, .026, b.BIEL, .7), (.45, .083, b.MIEDZ, 1), (.605, .026, b.BIEL, .7), (.76, .083, b.MIEDZ, 1), (.915, .036, b.MOSIADZ, .6)):
        graniastoslup([P(s - k, 40), P(s + k, 40), P(s + k, 40 + 26 * h), P(s + k * .62, 40 + 38 * h), P(s - k * .62, 40 + 38 * h), P(s - k, 40 + 26 * h)], -L, L, m)
        for i in range(4):
            x = -L + (i + .5) * 473
            if k > .05:
                for d in (-22, 22): izolator((x + d, *P(s, 0)), (0, ny, nz), 42, 17, b.BIEL, 2, 8)
                graniastoslup([P(s - k * 1.18, 36), P(s + k * 1.18, 36), P(s + k * 1.18, 86), P(s - k * 1.18, 86)], x - 8, x + 8, b.TYTAN)
            else: graniastoslup([P(s - k, 0), P(s + k, 0), P(s + k, 42), P(s - k, 42)], x - 6, x + 6, b.TYTAN)
    # galeria: dwa pasy okien między białymi gzymsami, pilastry co 118 m; jej dach to plac zakładów
    graniastoslup([(2330, -420), (2330, 236), (2352, D), (2590, D), (2610, 236), (2610, -420)], -L, L, b.POPIEL)
    pudlo(-L, L, 2316, 2334, 62, 88, b.BIEL); pudlo(-L, L, 2318, 2334, 142, 156, b.BIEL); pudlo(-L, L, 2304, 2340, 222, 246, b.BIEL)
    pudlo(-L, L, 2325, 2331, 92, 140, b.OKNA); pudlo(-L, L, 2325, 2331, 160, 218, b.OKNA)
    pudlo(-L, L, 2300, 2316, 84, 88, b.GRAFIT); barierka(-L, L, 2301, 88, krok=59)
    pudlo(-L, L, 2305, 2309, 217, 221, b.CIEPLE)
    for i in range(16):
        x = -L + (i + .5) * 118.25; pudlo(x - 7, x + 7, 2312, 2334, 62, 236, b.KOSC if i % 4 else b.MOSIADZ)


def radiatory():
    """Ściana od kosmosu: ciężki pas nośny, cztery piętra płyt radiatora wzdłuż toru, nad nimi wysunięty plac na wspornikach."""
    graniastoslup([(2560, -640), (2600, -420), (2610, 60), (2700, 60), (2760, -60), (2760, -520), (2680, -660)], -L, L, b.TYTAN)
    graniastoslup([(2010, -640), (2010, -560), (2560, -520), (2680, -660), (2560, -740), (2140, -740)], -L, L, b.GRAFIT)
    for z in (-500, -372, -244, -116):                                            # płyty radiatora pochylone ku pustce, każda z dwoma kolektorami
        graniastoslup([(2752, z), (2752, z + 8), (2880, z + 86), (2884, z + 80)], -L, L, b.BIEL_C)
        rura_x(2756, z + 4, 11, -L, L, b.MIEDZ, 6); rura_x(2882, z + 84, 7, -L, L, b.BIEL, 6)
    for i in range(8):
        x = -L + (i + .5) * 236.5
        for z in (-500, -372, -244, -116): graniastoslup([(2750, z - 26), (2750, z + 1), (2874, z + 78), (2874, z + 68)], x - 5, x + 5, b.TYTAN)
        pudlo(x - 13, x + 13, 2700, 2756, -540, 20, b.POPIEL, 6)
        graniastoslup([(2606, 70), (2700, 70), (2872, 226), (2606, 226)], x - 9, x + 9, b.POPIEL)      # wsporniki placu
    pudlo(-L, L, 2600, Y_PLACU[1], 226, D, b.TYTAN); pudlo(-L, L, Y_PLACU[1] - 6, Y_PLACU[1] + 6, 220, D + 8, b.BIEL); pudlo(-L, L, Y_PLACU[1] + 4, Y_PLACU[1] + 7, 232, 236, b.CIEPLE)
    pasek(-L, L, 2655, 60, 60, 26, b.MIEDZ)
    # plac: szyny suwnic, kanał kablowy, poręcze na obu krawędziach
    for y in (2388, 2676): pasek(-L, L, y, D, 7, 4, b.STAL); pasek(-L, L, y, D - .5, 22, 1.6, b.GRAFIT)
    pasek(-L, L, 2766, D, 20, 2, w.vent); barierka(-L, L, 2343, D, krok=86, wys=6.0); barierka(-L, L, Y_PLACU[1] - 3, D + 8, krok=86, wys=6.0)


def przekroj():
    rurociag(); rozdzielnia(); radiatory(); wspornik_planety()


# ══ To, co w koncepcji stało na dachu rozdzielni ══
def zasilanie(xs=(-150, 0, 150), y=2430):
    """Przepusty wysokiego napięcia, z których prąd schodzi miedzianymi łukami do szyn."""
    for x in xs:
        w.block(x, y, D, 96, 96, 40, b.POPIEL, 14, 8)
        b.izolator_wn((x, y, D + 40), (0, 0, 1), 250, 46, n=14)
        toczone((x, y, D + 290), (0, 0, 1), [(0, 26), (10, 52), (26, 60), (42, 52), (52, 26), (70, 14)], b.MOSIADZ, 14)
        rura(wygladz([(x, y, D + 338), (x, 2312, D + 338), (x, 2264, 58)], 62, 5), 15, b.MIEDZ, 8)
    rura_x(y, D + 348, 13, xs[0] - 20, xs[-1] + 20, b.MIEDZ, 8)


def zbiorniki(xs, y=2400):
    """Zbiorniki helu z mosiężnymi kolankami."""
    for x in xs:
        r = 46
        toczone((x - 88, y, 318), (1, 0, 0), [(0, 16), (8, 32), (24, r), (152, r), (168, 32), (176, 16)], b.BIEL_G, 20)
        for d in (-48, 48): pudlo(x + d - 8, x + d + 8, y - 38, y + 38, D, 306, b.TYTAN)
        for d in (-30, 30): toczone((x + d - 5, y, 318), (1, 0, 0), [(0, r + 5), (10, r + 5)], b.MOSIADZ, 20)
        rura(wygladz([(x, y, 362), (x, y, 384), (x, y + 120, 384), (x, y + 120, D)], 18), 9, b.MOSIADZ, 6)


def sprezarki(x0, x1, y=2535, ziarno=5):
    los = random.Random(ziarno); n = max(1, round((x1 - x0) / 128))
    for q in range(n):
        x = x0 + (q + .5) * (x1 - x0) / n + los.uniform(-14, 14); h = los.choice((26, 38, 54)); sz = los.uniform(60, 96)
        w.block(x, y, D, sz, 86, h, los.choice((b.POPIEL, b.BIEL_C, b.KOSC)), 8, 5); w.block(x, y, D + h, sz * .6, 50, 4, w.vent)


def wezel():
    """Węzeł zasilania: pierścieniowy magazyn prądu, chłodnie, sterownia z napisem i lądowisko."""
    y = 2560
    w.drum(0, y, D, 300, 40, b.POPIEL, 32); w.drum(0, y, 292, 178, 560, b.BIEL, 32)                              # wieża magazynu
    for z in (330, 470, 700, 810): toczone((0, y, z), (0, 0, 1), [(0, 184), (5, 190), (15, 190), (20, 184)], b.MOSIADZ, 32)
    for z in (356, 398, 726, 764): toczone((0, y, z), (0, 0, 1), [(0, 181), (30, 181)], b.OKNA, 32)
    toczone((0, y, 852), (0, 0, 1), [(0, 196), (16, 206), (34, 196), (90, 120), (112, 60)], b.BIEL, 32); toczone((0, y, 964), (0, 0, 1), [(0, 30), (120, 22), (124, 5), (260, 3)], b.STAL, 10)
    pudlo(-6, 6, y - 6, y + 6, 1222, 1236, b.CZERWONE)
    R, r, zt = 274, 54, 584                                                                                        # pierścień magazynu: miedź na przemian z białymi osłonami
    n = 48
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + (1 if i % 6 in (0, 1) else .78)) / n; osl = i % 6 in (0, 1); q = r + (13 if osl else 0); p = []
        for a in (a0, a1): p.append([((R + q * math.cos(t)) * math.cos(a), y + (R + q * math.cos(t)) * math.sin(a), zt + q * math.sin(t)) for t in [2 * math.pi * (j + .5) / 12 for j in range(12)]])
        b.loft(p, b.BIEL if osl else b.MIEDZ if i % 3 else b.MIEDZ_J)
    for i in range(8):
        a = 2 * math.pi * (i + .5) / 8; c, s = math.cos(a), math.sin(a)
        rura([(264 * c, y + 264 * s, 292), (264 * c, y + 264 * s, zt - 46)], 16, b.TYTAN, 8); rura([(176 * c, y + 176 * s, zt), (228 * c, y + 228 * s, zt)], 20, b.STAL, 8)
    for s in (-1, 1):                                                                                                # chłodnie i przepusty po bokach
        for k, (x, rr, h) in enumerate(((s * 480, 96, 420), (s * 690, 78, 330))):
            w.drum(x, 2482, D, rr, h, b.BIEL, 24); toczone((x, 2482, D + h), (0, 0, 1), [(0, rr + 8), (14, rr + 14), (26, rr + 8), (60, rr * .5)], b.POPIEL, 24)
            for z in range(300, int(D) + h - 20, 70): toczone((x, 2482, z), (0, 0, 1), [(0, rr + 1), (3, rr + 6), (11, rr + 6), (14, rr + 1)], b.MOSIADZ if (z // 70) % 2 else b.BIEL_C, 24)
            pudlo(x - 16, x + 16, 2482 - rr - 6, 2482 - rr + 10, 270, D + h - 14, b.OKNA)
            rura(wygladz([(x, 2482, D + h + 50), (x, 2482, D + h + 110), (x - s * (200 - k * 10), 2482, D + h + 110)], 50, 5), 17, b.MIEDZ, 10)
        for x in (838, 890):
            b.izolator_wn((s * x, 2430, D), (0, 0, 1), 220, 38); toczone((s * x, 2430, 472), (0, 0, 1), [(0, 22), (8, 42), (20, 48), (32, 42), (40, 20)], b.MOSIADZ, 12)
            rura(wygladz([(s * x, 2430, 500), (s * x, 2280, 500), (s * x, 2178, 60)], 60, 5), 13, b.MIEDZ, 8)
        # lądowisko z promem obsługi: na wysięgniku nad krawędzią placu
        w.block(s * 480, 2752, 330, 300, 190, 20, b.POPIEL, 40, 6); pudlo(s * 480 - 110, s * 480 + 110, 2680, 2684, 350, 352, b.BURSZTYN); pudlo(s * 480 - 110, s * 480 + 110, 2820, 2824, 350, 352, b.BURSZTYN)
        w.block(s * 480, 2752, D, 60, 60, 80, b.TYTAN, 14, 0)
        prom(s * 480, 2752, 366)
    w.block(0, 2316, D, 420, 60, 120, b.BIEL, 18, 10); pudlo(-190, 190, 2282, 2288, 268, 352, b.OKNA); pudlo(-206, 206, 2272, 2290, 262, 268, b.POPIEL)          # sterownia nad torem
    w.block(0, 2186, 300, 500, 20, 74, b.GRAFIT, 6, 4); pudlo(-200, 200, 2190, 2220, 282, 300, b.POPIEL); pudlo(-200, 200, 2196, 2290, 288, 298, b.TYTAN)
    with b.uklad(lambda x, y_, z: (-x, 2175 - y_, z)): w.napis('PLANETA 21', 0, 0, 337, 42, w.enamel)


def prom(x, y, z, k=1.0):
    """Mały prom obsługi, dziób w kierunku lotu."""
    b.loft([[(x + dx * k, y + q * h * k, z + v * h * .5 * k) for q, v in ((-1, -1), (1, -1), (1, .4), (.5, 1), (-.5, 1), (-1, .4))] for dx, h in ((-48, 13), (-30, 20), (26, 20), (52, 7))], b.BIEL)
    pudlo(x + 18 * k, x + 34 * k, y - 11 * k, y + 11 * k, z + 6 * k, z + 11 * k, b.OKNA); pudlo(x - 51 * k, x - 48 * k, y - 9 * k, y + 9 * k, z - 4 * k, z + 3 * k, b.POLE[0])


def czolo(strona):
    """Zamknięcie przekroju przy kotwicy: gruba biała przegroda, w którą wchodzą szyny prądowe i rurociąg; w niej brama drogi obsługi, gniazda kabli i okna."""
    zn = -1 if strona == 'poczatek' else 1
    def P(d0, d1, y0, y1, z0, z1, m, f=0): pudlo(*sorted((zn * (L - d0), zn * (L - d1))), y0, y1, z0, z1, m, f)      # d — odległość od styku w głąb przęsła
    def G(p, d0, d1, m, f=0): graniastoslup(p, *sorted((zn * (L - d0), zn * (L - d1))), m, f)
    G([(2012, -760), (2012, -130), (2252, 110), (2890, 110), (2890, -540), (2680, -760)], 4, 52, b.BIEL); P(4, 52, 2270, 2890, 108, 292, b.BIEL)
    P(0, 60, 2262, 2894, 288, 306, b.MOSIADZ); P(2, 58, 2020, 2680, -772, -756, b.MOSIADZ); P(1, 54, 2884, 2896, -530, 292, b.POPIEL)
    # lico ku kotwicy: podział na płyty, dwa rzędy okien, brama, sześć gniazd szyn prądowych
    P(1, 8, 2340, 2860, 176, 196, b.OKNA); P(1, 8, 2340, 2860, 212, 232, b.OKNA); P(1, 8, 2300, 2880, 160, 166, b.CIEPLE); P(1.5, 8, 2300, 2880, 118, 126, b.MOSIADZ)
    for y0, y1, z0, z1, m in ((2320, 2590, -160, 96, b.BIEL_C), (2606, 2876, -160, 96, b.KOSC), (2040, 2300, -430, -176, b.KOSC), (2320, 2590, -430, -176, b.BIEL_C), (2606, 2876, -430, -176, b.BIEL_C), (2040, 2300, -730, -446, b.BIEL_C), (2320, 2590, -730, -446, b.KOSC)): P(1.5, 8, y0, y1, z0, z1, m)
    P(1, 9, 2676, 2806, -20, 76, b.POPIEL); P(.5, 7, 2688, 2794, -20, 66, b.GRAFIT); P(0, 9, 2690, 2792, -19, -14, b.CIEPLE)
    for y, zz in ((2078, -186), (2170, -98), (2264, -8)): toczone((zn * (L - 1), y, zz - 40), (-zn, 0, 0), [(0, 30), (3, 40), (10, 40)], b.MOSIADZ, 16); toczone((zn * L, y, zz - 40), (-zn, 0, 0), [(0, 24), (10, 24)], b.MIEDZ, 16)
    for z0 in (-300, -240): P(1, 8, 2360, 2550, z0, z0 + 26, w.vent)
    # od strony przęsła: listwa światła i kołnierze rury helu
    P(52, 62, 2350, 2850, 262, 280, b.CIEPLE)
    toczone((zn * (L - 2), Y_HELU, Z_HELU), (-zn, 0, 0), [(0, R_HELU + 26), (46, R_HELU + 26)], b.BIEL, 24); toczone((zn * (L - 48), Y_HELU, Z_HELU), (-zn, 0, 0), [(0, R_HELU + 32), (9, R_HELU + 32)], b.MOSIADZ, 24)
