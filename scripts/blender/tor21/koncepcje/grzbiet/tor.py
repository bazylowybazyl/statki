# ŻYWY GRZBIET — sam przyspieszacz: szyny i cewki pasa głównego, kil, wręgi zawieszone na grzbiecie, pasy boczne, magistrale.
# Wspólny dla wszystkich odmian przęsła i dla tunelu, więc styk X = ±946 zawsze pasuje.
# Zasada układu: ciężko od kosmosu (siła 15 g dociska platformy do +Y), lekko od planety; prześwity biegną WZDŁUŻ toru.
from narz import *

X0, X1 = -946.0, 946.0
KROK_CEWKI = 1892.0 / 60                             # moduł uzwojenia; fala staje w tej samej siatce
Y_SZYNY = 370.0
WREGI = (-473.0, 473.0)


def cewki(y, z, szer, wys, dl, ile, m=miedz):
    """Uzwojenia w korycie szyny: miedziany blok z grafitową nakładką."""
    k = 1892.0 / ile
    for i in range(ile):
        x = X0 + (i + .5) * k
        pudlo(x - dl / 2, x + dl / 2, y - szer / 2, y + szer / 2, z, z + wys, m, 'd')
        pudlo(x - dl * .30, x + dl * .30, y - szer * .57, y + szer * .57, z + wys, z + wys + 5, grafit, 'dpt')


def szyna_glowna(s, tunel=False):
    """Szyna nośna pod płozą platformy. Od kosmosu (s = 1) dwa razy cięższa: kołnierz oporowy i trzy szyny prądowe."""
    q = lambda p: [(s * y, z) for y, z in p]
    if s > 0:
        ciag(q([(284, -560), (284, -650), (330, -770), (600, -770), (664, -690), (664, -560)]), X0, X1, tytan, False)
        ciag(q([(284, -562), (284, -474), (300, -458), (320, -458), (320, -562)]), X0, X1, [perla, perla, perla, grafit, grafit], False)
        ciag(q([(420, -562), (420, -458), (462, -458), (512, -492), (512, -562)]), X0, X1, [grafit, perla, perla, perla, grafit], False)
        ciag(q([(626, -562), (626, -486), (640, -470), (664, -470), (676, -486), (676, -640), (664, -652)]), X0, X1, [grafit, mosiadz, porcelana, porcelana, porcelana, grafit, grafit], False)
        for y, m in ((542, stal), (572, w.patina), (602, mosiadz)): rura([(X0, y, -536), (X1, y, -536)], 9.5, m, 8)
        for i in range(20): pudlo(X0 + 47.3 + i * 94.6 - 7, X0 + 47.3 + i * 94.6 + 7, 524, 622, -560, -521, grafit, 'd')
        for i in range(20):                                                                     # pancerz oporowy: płyty, kratki, klapy, światła
            x = X0 + 1 + i * 94.6; kwad((x, 676.4, -636), (x + 2.4, 676.4, -636), (x + 2.4, 676.4, -487), (x, 676.4, -487), grafit)
            for u in range(3): pudlo(x + 14 + u * 25, x + 32 + u * 25, 676, 678, -566, -526, blacha if (i + u) % 4 else satyna, 'd')
            if i % 2: pudlo(x + 88, x + 91, 676, 679, -520, -500, cieple, 'd')
        rura([(X0, 679, -508), (X1, 679, -508)], 3.4, mosiadz, 6); rura([(X0, 679, -580), (X1, 679, -580)], 5, stal, 6)
        pudlo(X0, X1, 668, 700, -604, -598, lupek, 'pt'); pudlo(X0, X1, 698, 700, -598, -589, stal, 'dpt')          # pomost obsługi
        for i in range(10): pudlo(X0 + 94.6 + i * 189.2 - 3, X0 + 94.6 + i * 189.2 + 3, 676.5, 679, -560, -540, cieple, 'dpt')
    else:
        ciag(q([(296, -560), (296, -640), (338, -720), (402, -720), (444, -640), (444, -560)]), X0, X1, tytan, False)
        ciag(q([(296, -562), (296, -474), (308, -458), (322, -458), (322, -562)]), X0, X1, [perla, perla, perla, grafit, grafit], False)
        ciag(q([(418, -562), (418, -458), (432, -458), (444, -474), (444, -562)]), X0, X1, [grafit, perla, perla, perla, grafit], False)
        rura([(X0, -470, -590), (X1, -470, -590)], 8, mosiadz, 8)
        for i in range(10): pudlo(X0 + 94.6 + i * 189.2 - 5, X0 + 94.6 + i * 189.2 + 5, -478, -444, -604, -582, grafit, 'g')
        zlacza(-321, -308, -457.6); zlacza(-432, -419, -457.6)
    if s > 0 and not tunel:                                                                     # wierzch kołnierza: rowek czujników, klapy, znaki odległości, kratki na skosie
        pudlo(X0, X1, 446, 449, -458, -457, stal, 'dpt'); pudlo(X0, X1, 466, 469, -460.8, -458.6, mosiadz, 'dpt')
        for i in range(20):
            x = X0 + 1 + i * 94.6; pudlo(x + 22, x + 52, 426, 441, -458, -456.8, satyna if i % 3 else tytan, 'd'); pudlo(x + 60, x + 64, 427, 440, -458, -457, zolty if i % 5 == 0 else grafit, 'd')
            for u in range(2): a = x + 12 + u * 42; kwad((a, 474, -465.4), (a + 28, 474, -465.4), (a + 28, 504, -485.8), (a, 504, -485.8), blacha)
            kwad((x, 462, -457.4), (x + 2.2, 462, -457.4), (x + 2.2, 512, -491.4), (x, 512, -491.4), grafit)
    if s > 0: zlacza(301, 319, -457.6); zlacza(421, 461, -457.6); zlacza(641, 663, -469.6, 10)
    y = s * Y_SZYNY
    b0 = 283.6 if s > 0 else -295.6                                                               # lico od strony kilu: listwa, klapy i lampki
    for i in range(20):
        x = X0 + 1 + i * 94.6; kwad((x, b0, -560), (x + 2.2, b0, -560), (x + 2.2, b0, -475), (x, b0, -475), grafit); u = -1 if s > 0 else 1
        if i % 2: pudlo(x + 20, x + 56, *sorted((b0, b0 + u * 2)), -536, -508, blacha, 'd'); pudlo(x + 64, x + 72, *sorted((b0, b0 + u * 2.4)), -526, -520, cieple, 'd')
    pudlo(X0, X1, *sorted((b0, b0 + (-3 if s > 0 else 3))), -494, -489, mosiadz, 'pt')
    pudlo(X0, X1, y - 49, y + 49, -545, -530, guma, 'dptko')
    pudlo(X0, X1, y - 3.2, y + 3.2, -530, -527.5, cyjan_cichy, 'dpt')
    cewki(y, -530, 78, 46, 20, 60)


def zlacza(y0, y1, z, ile=20, m=grafit, szer=4.0, faza=.5):
    """Szczeliny dylatacyjne na wierzchu listwy: podział na płyty po niecałe sto metrów."""
    k = 1892.0 / ile
    for i in range(ile): x = X0 + (i + faza) * k; kwad((x - szer / 2, y0, z), (x + szer / 2, y0, z), (x + szer / 2, y1, z), (x - szer / 2, y1, z), m)


JARZMA = 30
def poklad():
    """Dno przyspieszacza między szynami: ciemne płyty i jarzma stojana, po których biegnie fala. Poza szynami tor jest otwarty."""
    for a, b in ((-298, -62), (62, 288)):
        kwad((X0, a, -604), (X1, a, -604), (X1, b, -604), (X0, b, -604), lupek)
        c = (a + b) / 2
        for y, sz, m in ((c - 62, 7, stal), (c + 62, 7, stal), (c, 34, blacha)): pudlo(X0, X1, y - sz / 2, y + sz / 2, -604, -597, m, 'dpt')
        for i in range(JARZMA):
            x = X0 + (i + .5) * 1892.0 / JARZMA; ciag([(a, -604), (a, -588), (a + 14, -578), (b - 14, -578), (b, -588), (b, -604)], x - 8, x + 8, [tytan, stal, tytan, stal, tytan, tytan], True, (5,))
        zlacza(a + 4, b - 4, -603.4, 10, guma, 6)


def kil():
    """Stępka: niesie skręcanie całego toru, w grzbiecie linia prowadzenia i kabel sterujący."""
    ciag([(-66, -560), (-58, -530), (58, -530), (66, -560), (66, -650), (20, -910), (-20, -910), (-66, -650)], X0, X1,
         [tytan, grafit, tytan, tytan, tytan, stal, tytan, tytan], False)
    for i in range(8):
        a = X0 + i * 236.5 + 5
        for s in (-1, 1):
            ciag([(s * 12, -530), (s * 12, -518), (s * 46, -516), (s * 57, -524), (s * 57, -530)], a, a + 226.5, perla if i % 4 else satyna)
    pudlo(X0, X1, -4, 4, -530, -524, cyjan_cichy, 'dpt')
    rura([(X0, 78, -600), (X1, 78, -600)], 7, mosiadz, 6); rura([(X0, -78, -600), (X1, -78, -600)], 7, stal, 6)


def wregi():
    """Wręga: wspornik wyrastający z grzbietu, głęboki od kosmosu, cienki od planety, z ramieniem łagodnie podniesionym pod pas boczny."""
    ram = [(-1766, -436), (-1330, -436), (-1262, -444), (-1206, -470), (-1160, -512), (-1112, -556), (-1052, -582), (-980, -590)]
    gora = ram + [(1000, -590), (1090, -578), (1160, -540), (1210, -488), (1262, -446), (1330, -436), (1960, -436)]
    dol = [(1960, -900), (1640, -905), (1200, -876), (640, -806), (0, -742), (-700, -690), (-1000, -668), (-1140, -636), (-1250, -572), (-1360, -512), (-1500, -484), (-1766, -474)]
    for x in WREGI:
        # od planety wręga jest smukła: w pędzie jej smuga nie może zasłonić globu pod torem
        ciag([p for p in gora if p[0] < 0] + [(0, -590)] + [p for p in dol if p[0] <= 0], x - 14, x + 14, tytan); ciag([(0, -590)] + [p for p in gora if p[0] > 0] + [p for p in dol if p[0] >= 0], x - 26, x + 26, tytan)
        wreg(ram[1:] + [(-440, -590)], x, 40, 11, perla); wreg([(640, -590)] + gora[9:-1], x, 78, 11, perla)
        wreg([p for p in reversed(dol) if p[0] <= 0][1:], x, 36, -8, satyna); wreg([p for p in reversed(dol) if p[0] >= 0], x, 70, -9, satyna)
        for y in range(-900, -470, 84): pudlo(x - 17, x + 17, y - 2, y + 2, -579, -576, cieple, 'dpt')
        for y in range(720, 1000, 84): pudlo(x - 31, x + 31, y - 2, y + 2, -579, -576, cieple, 'dpt')
        for y0, y1, z, zz in ((-960, -480, -676, -600), (690, 1180, -780, -606)):                    # wnęki w ściankach, w nich galeria przejścia
            g = 14 if y0 < 0 else 26
            for s in (-1, 1):
                kwad((x + s * (g + .6), y0, z), (x + s * (g + .6), y1, z), (x + s * (g + .6), y1, zz), (x + s * (g + .6), y0, zz), blacha)
                for k in range(6): y = y0 + (y1 - y0) * (k + .5) / 6; pudlo(*sorted((x + s * (g + .6), x + s * (g + 1.4))), y - 22, y + 22, zz - 34, zz - 18, OKNA[k % 3], 'd')
    for x in (-788.3, -157.7, 157.7, 788.3): pudlo(x - 9, x + 9, 660, 1900, -622, -600, grafit)
    for i, x in enumerate((-788.3, -473, -157.7, 157.7, 473)):                                    # stężenia tylko przy szynie oporowej, gdzie siła jest największa
        a, b = (700, 1010) if i % 2 else (1010, 700); rura([(x, a, -616), (x + 315.3, b, -616)], 7.5, stal, 5)


def aleja(s, y0, y1, z, los, h=58, drzewa=(18, 42), krok=19):
    """Zielona aleja między pasami: szpaler pod niskim sklepieniem ze szkła, ciągły na całym ringu."""
    cy, r = s * (y0 + y1) / 2, (y1 - y0) / 2
    gaj(-940, 940, cy - r + 9, cy + r - 9, z, los, krok, drzewa, kwiaty=.05)
    kwad((X0, cy - r, z), (X1, cy - r, z), (X1, cy + r, z), (X0, cy + r, z), ziemia); p = ostroluk(cy, z + 8, r + 2, h, 6, wykl=1.1)
    for i in range(20): wreg(p, X0 + 47.3 + i * 94.6, 10 if i % 5 == 2 else 4, 7 if i % 5 == 2 else 3.6, porcelana if i % 5 == 2 else satyna, True)
    for a, b in ((X0, 0), (0, X1)):
        for q, t in zip(p, p[1:]): tafla((a, *q), (b, *q), (b, *t), (a, *t))
    y, zz = p[3]; pudlo(X0, X1, y - 2.4, y + 2.4, zz, zz + 5, mosiadz, 'dpt')
    for u in (-1, 1): pudlo(X0, X1, cy + u * (r - 4) - 1.5, cy + u * (r - 4) + 1.5, z, z + 4, listwa, 'dpt')


def magistrale(tunel=False, glowny=True):
    """Między pasami: od kosmosu pień energetyczny w korycie, a na nim zielona aleja; od planety jedna lekka belka z rurociągiem.
    W tunelu aleja biegnie po obu stronach."""
    los = random.Random('aleja')
    ciag([(1012, -610), (1012, -524), (1022, -512), (1036, -512), (1036, -566), (1072, -566), (1072, -520), (1082, -510), (1228, -510), (1238, -520), (1238, -610)], X0, X1,
         [perla, perla, perla, grafit, grafit, grafit, porcelana, porcelana, porcelana, porcelana, tytan], False)
    for y, z, r, m in ((1045, -541, 7, w.patina), (1062, -541, 7, mosiadz)): rura([(X0, y, z), (X1, y, z)], r, m, 7)
    zlacza(1012, 1036, -511.6, 20)
    for i in range(20): x = X0 + 47.3 + i * 94.6; pudlo(x - 5, x + 5, 1037, 1071, -566, -530, stal, 'dko')
    aleja(1, 1088, 1222, -510, los, krok=31 if tunel else 19)
    pudlo(X0, X1, 1006.5, 1012, -548, -543, polmrok, 'dpt')
    for i in range(16):                                                                         # przyłącza i zawory na ścianie koryta, od strony pasa zewnętrznego
        x = X0 + 59.1 + i * 118.25; pudlo(x - 20, x + 20, 1238, 1246, -596, -536, satyna if i % 3 else mosiadz, 'd'); pudlo(x - 14, x + 14, 1246, 1246.8, -552, -546, cieple if i % 3 else bursztyn, 'd')
    if tunel: ciag([(-1012, -610), (-1012, -520), (-1022, -510), (-1228, -510), (-1238, -520), (-1238, -610)], X0, X1, porcelana, False); aleja(-1, 1024, 1222, -510, los, krok=33)
    else:
        ciag([(-1012, -600), (-1012, -560), (-1022, -552), (-1064, -552), (-1064, -600)], X0, X1, [perla, perla, lupek, stal, tytan], False)
        rura([(X0, -1084, -578), (X1, -1084, -578)], 11, stal, 6)
        for i in range(20):                                                                     # pomost obsługi na belce: kratki, skrzynki, światła
            x = X0 + 47.3 + i * 94.6; pudlo(x - 32, x + 32, -1056, -1030, -552, -549.5, blacha, 'd')
            if i % 3 == 0: pudlo(x + 36, x + 44, -1062, -1044, -552, -536, satyna, 'd'); pudlo(x + 37, x + 43, -1044, -1043.4, -544, -540, cieple, 'd')
        zlacza(-1064, -1022, -551.4, 20, grafit, 3); pudlo(X0, X1, -1066, -1064, -552, -545, perla, 'ptd')
    pudlo(X0, X1, -1012, -1008, -572, -568, polmrok, 'dpt')


def pas_boczny(s, tunel=False):
    """Tor pasa bocznego: dwie szyny z cewkami. Od kosmosu leży na korzeniu grzbietu, od planety na smukłej belce z galerią."""
    c = s * 1550.0
    for t in (-1, 1):
        y = c + t * 105
        ciag([(y - 37, -436), (y - 37, -330), (y + 37, -330), (y + 37, -436)], X0, X1, [grafit, guma, grafit, tytan], False)
        for u in (-1, 1): ciag([(y + u * 22, -331), (y + u * 22, -262), (y + u * 32, -262), (y + u * 41, -274), (y + u * 41, -331)], X0, X1, [grafit, stal, perla, stal, grafit], False)
        pudlo(X0, X1, y - 1.8, y + 1.8, -329, -327, cyjan_cichy, 'dpt')
        cewki(y, -329, 34, 32, 16, 40)
        for u in (-1, 1): a, b = sorted((y + u * 22.5, y + u * 32)); zlacza(a, b, -261.4, 20)
        pudlo(X0, X1, y + t * 41, y + t * 45, -306, -300, mosiadz, 'dpt')
    # boki belki pod szyną: żebra chłodzące, listwa i światła obsługi
    for u in (-1, 1):
        y = c + u * 142
        for i in range(20): x = X0 + 47.3 + i * 94.6; pudlo(x - 30, x + 30, *sorted((y, y + u * 7)), -424, -344, blacha if i % 4 else satyna, 'd')
        pudlo(X0, X1, *sorted((y, y + u * 9)), -338, -331, perla, 'pt'); pudlo(X0, X1, *sorted((y, y + u * 6)), -436, -430, perla, 'pt')
        for i in range(10): x = X0 + 94.6 + i * 189.2; pudlo(x - 9, x + 9, *sorted((y + u * 7, y + u * 9.4)), -390, -382, cieple, 'd')
    for i in range(8): pudlo(X0 + 118.25 + i * 236.5 - 14, X0 + 118.25 + i * 236.5 + 14, c - 70, c + 70, -400, -372, tytan)
    rura([(X0, c, -388), (X1, c, -388)], 12, mosiadz, 6)
    if s < 0 and not tunel:
        # belka niosąca: w środku galeria obsługi z oknami na planetę, na zewnątrz pomost z poręczą
        ciag([(-1712, -436), (-1712, -462), (-1690, -540), (-1660, -560), (-1580, -560), (-1550, -540), (-1540, -436)], X0, X1,
             [perla, ciemne, perla, tytan, perla, ciemne, tytan], False)
        lo = random.Random(3)
        for i in range(130):
            x = X0 + 8 + i * 14.5
            if lo.random() < .6: m = lo.choices(OKNA, (6, 2, 1, 3, 1))[0]; dodaj([(x, -1705.4 - .8, -483), (x + 9, -1705.4 - .8, -483), (x + 9, -1710.4 - .8, -465), (x, -1710.4 - .8, -465)], [(0, 1, 2, 3)], m)
            if lo.random() < .6: m = lo.choices(OKNA, (6, 2, 1, 3, 1))[0]; dodaj([(x, -1545.0, -495), (x + 9, -1545.0, -495), (x + 9, -1541.5, -458), (x, -1541.5, -458)], [(0, 1, 2, 3)], m)
        pudlo(X0, X1, -1770, -1700, -330, -324, lupek, 'pt'); ciag([(-1786, -340), (-1786, -300), (-1778, -292), (-1770, -300), (-1770, -340)], X0, X1, [perla] * 5, False)
        pudlo(X0, X1, -1770, -1766.5, -318, -313, polmrok, 'dptk')
        for i in range(8): x = X0 + 118.25 + i * 236.5; rura([(x, -1778, -338), (x, -1700, -452)], 6, stal, 5)
    else:
        ciag([(s * a, b) for a, b in ((1690, -436), (1690, -340), (1900, -340), (1900, -436))], X0, X1, [grafit, lupek, tytan, tytan], False)


def zasil_boczny(tunel):
    """W tunelu wręgi zastępuje dno, zostają same siodła pod szynami pasów bocznych."""
    for s in (-1, 1):
        for i in range(8):                                                                      # łukowe wsporniki nad wodą
            x = X0 + 118.25 + i * 236.5
            for y in (1445, 1655): wreg([(s * (y - 92), -640), (s * (y - 60), -530), (s * y, -470), (s * (y + 60), -530), (s * (y + 92), -640)][::s], x, 26, 34, porcelana)
            pudlo(x - 13, x + 13, *sorted((s * 1380, s * 1720)), -460, -436, tytan, 'd')


def tor(tunel=False, glowny=True):
    if glowny: szyna_glowna(1, tunel); szyna_glowna(-1, tunel); poklad(); kil()
    magistrale(tunel, glowny); pas_boczny(1, tunel); pas_boczny(-1, tunel)
    zasil_boczny(tunel) if tunel else wregi()


# ── Fala: cewki świecą tylko przy platformie i gasną z odległością ──
def _odcien(t):
    """t: 0 pod platformą … 1 na skraju → numer odcienia albo None."""
    i = int(t * len(FALA)); return i if i < len(FALA) else None


def fala_glowna(od, do, srodek=120.0, zasieg=2300.0, tyl=1500.0):
    """Odcinek fali pasa głównego od–do (względem platformy, w siatce cewek): czoła uzwojeń, linia kilu i jarzma stojana.
    Siatka powstaje wokół własnego środka. → przesunięcie środka [m]."""
    i0, i1 = math.ceil(od / KROK_CEWKI), math.floor(do / KROK_CEWKI - 1e-6); sr = (i0 + i1) // 2
    for i in range(i0, i1 + 1):
        d = i * KROK_CEWKI - srodek; x = (i - sr) * KROK_CEWKI; t = abs(d) / (zasieg if d > 0 else tyl); k = _odcien(max(0, t - .22) / .78)
        if k is None: continue
        m = FALA[k]; z = -478.4
        for s in (-1, 1):
            y = s * Y_SZYNY
            kwad((x - 7, y - 45, z), (x + 7, y - 45, z), (x + 7, y + 45, z), (x - 7, y + 45, z), m)
            for u in (-1, 1): kwad((x - 11, y + u * 47.4, -520), (x + 11, y + u * 47.4, -520), (x + 11, y + u * 47.4, -472), (x - 11, y + u * 47.4, -472), FALA[min(6, k + 1)])
        if i % 2 == 0:
            pudlo(x - 9, x + 9, -5.5, 5.5, -526, -522, m, 'dpt')
            for a, b in ((-280, -76), (76, 270)): kwad((x + 13, a, -577), (x + 18.5, a, -577), (x + 18.5, b, -577), (x + 13, b, -577), m)
    return sr * KROK_CEWKI


def fala_boczna(od, do, c, zasieg=760.0):
    k0 = 1892.0 / 40
    for i in range(math.ceil(od / k0), math.floor(do / k0 - 1e-6) + 1):
        x = i * k0; k = _odcien(max(0, abs(x) / zasieg - .25) / .75)
        if k is None: continue
        for t in (-1, 1):
            y = c + t * 105
            kwad((x - 8, y - 18, -291), (x + 8, y - 18, -291), (x + 8, y + 18, -291), (x - 8, y + 18, -291), FALA[k])
            for u in (-1, 1): kwad((x - 11, y + u * 21.3, -322), (x + 11, y + u * 21.3, -322), (x + 11, y + u * 21.3, -280), (x - 11, y + u * 21.3, -280), FALA[min(6, k + 1)])
        if c > 0 and k < 5: pudlo(x - 9, x + 9, 1868, 1892, -150, -40, FALA[min(6, k + 1)], 'dptk')   # to samo w ścianie oporowej
