# AKWEDUKT · przęsło toru (1892 m). Od planety ku kosmosowi: lekki pas wewnętrzny, szczelina, posadzka pasa głównego z cewkami,
# belka oporowa z rzędem filarów, pas zewnętrzny jako nawa boczna pod łękami przyporowymi, galeria obsługi, wielka arkada z obręczą.
# Droga siły odśrodkowej: szyna oporowa → żebra oporowe → belka → filar → podwójny łęk → filar arkady → obręcz (cięgna wokół planety).
from ak_bryly import *

KC = 118.25                                          # podziałka cewek pasa głównego: 16 na przęsło
KB = 94.6                                            # podziałka cewek pasów bocznych: 20 na przęsło
Z_CEWKI, Z_CEWKI_B = -470.0, -274.0                  # wierzch cewek pasa głównego i pasów bocznych
RYL, RYP = 342.0, -340.0                             # osie szyn pasa głównego: oporowa (kosmos) i prowadząca (planeta)
RB = 125.0                                           # oś szyny pasa bocznego względem osi pasa
Y0, Y1 = 2652.0, 2808.0                              # lica wielkiej arkady
AR = 59.125                                          # moduł arkad i okien galerii


# ── Posadzka pasa głównego ──
def posadzka(prawy_gzyms=True, detal=True):
    p = [(-600, -760), (-600, -640), (-632, -610), (-650, -566), (-650, -530), (-640, -516), (-640, -506), (-622, -474), (-612, -470), (-612, -473), (-572, -473), (-572, -469), (-560, -469), (-552, -500),
         (-452, -500), (-444, -482), (-240, -482), (-232, -520), (-200, -560), (180, -560), (208, -520), (214, -482), (262, -482), (262, -500), (272, -500), (272, -482),
         (412, -482), (412, -500), (422, -500), (422, -482), (474, -482), (482, -508), (984, -508), (1006, -508)]
    k = [w.titan, w.titan, kosc, marmur, kosc, mosiadz, kosc, marmur, marmur, lupek, marmur, marmur, w.graphite, bazalt,
         w.graphite, lupek, w.graphite, w.graphite, bazalt, w.graphite, w.graphite, w.steel, w.graphite, w.graphite, w.graphite, lupek,
         w.graphite, w.graphite, w.graphite, w.steel, w.graphite, bazalt, w.graphite]
    if not prawy_gzyms: p, k = p[11:], k[11:]
    wyciag(p, -STYK, STYK, k[:len(p) - 1])
    pudlo(-STYK, STYK, -462, -456, -500, -496, zar2, konce=False)            # cicha linia prowadząca przy szynie
    if prawy_gzyms and detal: balustrada(-STYK, STYK, -607, -473, 8, 11.825, w.steel, mosiadz); lampy(-566, -469, 118.25, 6); spoiny((-650, -566), (-650, -530)); spoiny((-632, -610), (-650, -566)); spoiny((-572, -472.5), (-612, -472.5), 29.5625, w.graphite, 1.0)


def cewki_glowne(prosta=False):
    for i in range(16):
        x = -STYK + (i + .5) * KC
        cewka(x, RYP, Z_CEWKI, 115, 188, trawertyn, prosta=prosta); cewka(x, RYL, Z_CEWKI, 115, 132, trawertyn, prosta=prosta)
        for y in (238, 448): pudlo(x - 54, x + 54, y - 17, y + 17, -482, -472, w.titan, dol=False)     # bieguny szyny oporowej
        for d in (-36, 0, 36):
            for y in (238, 448): plyta(x + d - 9, x + d + 9, y - 13, y + 13, -471, braz)


def szyna_zbiorcza(ile=8):
    """Zasilanie w korycie między szynami: niski przewód zbiorczy w stalowej łusce, po bokach kryte kanały chłodzenia."""
    ym, r, n = -10.0, 62.0, 10; luk = lambda q: [(ym + q * cos(pi - pi * i / n), -560 + q * .62 * sin(pi - pi * i / n)) for i in range(n + 1)]
    wyciag(luk(r), -STYK, STYK, [w.graphite, w.titan, w.titan, lupek, lupek, lupek, lupek, w.titan, w.titan, w.graphite])
    pudlo(-STYK, STYK, ym - 5, ym + 5, -523, -519, mosiadz, konce=False)
    for s in (-1, 1):
        pudlo(-STYK, STYK, ym + s * 122 - 34, ym + s * 122 + 34, -560, -546, w.titan, konce=False)
        for i in range(ile): x = -STYK + (i + .5) * 2 * STYK / ile; plyta(x - 104, x + 104, ym + s * 122 - 25, ym + s * 122 + 25, -545, w.vent)
        pudlo(-STYK, STYK, ym + s * 172 - 4, ym + s * 172 + 4, -556, -548, braz, konce=False)
    for i in range(ile):
        x = -STYK + (i + .5) * 2 * STYK / ile
        przemiec(tor_yz(luk(r + 5), x), [(-5, -20), (3, -15), (3, 15), (-5, 20)], [w.graphite, lupek, w.graphite], zam=False)
        for s in (-1, 1): pudlo(x - 11, x + 11, *sorted((ym + s * 66, ym + s * 186)), -560, -543, w.graphite, dol=False)


def pole_oporowe(n=24):
    """Między szyną oporową i belką: kamienne żebra przenoszą nacisk, między nimi leżą zasobniki energii pod płaskimi kopułami."""
    for i in range(8):
        x = -STYK + (i + .5) * 236.5
        w.emit([(x + a * h, y, z) for y, h, z in ((492, 24, -486), (984, 40, -462)) for a in (-1, 1)] + [(x + a * h, y, -508) for y, h in ((492, 30), (984, 48)) for a in (-1, 1)],
               [(0, 2, 3, 1), (0, 4, 6, 2), (1, 3, 7, 5), (0, 1, 5, 4), (2, 6, 7, 3)], kosc if i % 2 else marmur)
        for d in (-1, 1): w.emit([(x + d * 7 - 3, 494, -484.4), (x + d * 7 + 3, 494, -484.4), (x + d * 13 + 3, 982, -460.4), (x + d * 13 - 3, 982, -460.4)], [(0, 1, 2, 3)], mosiadz)
        xx = -STYK + i * 236.5 if i else None
        if i: _zasobnik(xx, 0, n)
    for s in (-1, 1): _zasobnik(s * STYK, s, n)


def _zasobnik(x, polowa=0, n=24):
    """Płaska kopuła Ø 150 m w kamiennej ramie. Na styku przęseł stoi po połowie z każdej strony."""
    y = 738
    pr = [(96, -508), (96, -494), (84, -494), (80, -500), (72, -500), (66, -488), (48, -472), (26, -463), (20, -463), (20, -468)]
    k = [marmur, marmur, mosiadz, w.graphite, w.titan, w.titan, w.titan, mosiadz, mosiadz]
    zakres = range(n) if not polowa else [j for j in range(n) if (cos((j + .5) * 2 * pi / n) < 0) == (polowa > 0)]
    for (r0, z0), (r1, z1), m in zip(pr, pr[1:], k):
        for j in zakres:
            a, b = 2 * pi * j / n, 2 * pi * (j + 1) / n
            mm = m if not (m == w.titan and j % 3 == 0) else lupek
            czworokat((x + r0 * cos(a), y + r0 * sin(a), z0), (x + r0 * cos(b), y + r0 * sin(b), z0), (x + r1 * cos(b), y + r1 * sin(b), z1), (x + r1 * cos(a), y + r1 * sin(a), z1), mm)
    for j in zakres: a, b = 2 * pi * j / n, 2 * pi * (j + 1) / n; wielokat([(x, y, -468), (x + 20 * cos(a), y + 20 * sin(a), -468), (x + 20 * cos(b), y + 20 * sin(b), -468)], lapis)
    for sy in (-1, 1):                                                       # ramy w narożach pola
        x0, x1 = (x - 66 if polowa >= 0 else x, x + 66 if polowa <= 0 else x)
        for a, b in ((sy * 118, sy * 122), (sy * 206, sy * 210)): plyta(x0, x1, y + min(a, b), y + max(a, b), -506.6, braz)
        plyta(x0 + 8 * (polowa >= 0), x1 - 8 * (polowa <= 0), y + min(sy * 130, sy * 198), y + max(sy * 130, sy * 198), -506.8, w.vent)


def belka_oporowa():
    """Ciągła belka po stronie kosmosu: opierają się o nią żebra, z niej wyrastają filary. We wnęce biegną cięgna rozprężne."""
    p = [(1006, -508), (1006, -452), (1016, -436), (1016, -424), (1034, -420), (1034, -372), (1014, -368), (1014, -352), (1028, -326), (1056, -304), (1092, -294), (1168, -294), (1204, -304), (1230, -326), (1244, -352), (1244, -420)]
    k = [kosc, marmur, marmur, w.graphite, w.graphite, w.graphite, marmur, marmur, marmur, kosc, w.titan, kosc, marmur, marmur, kosc]
    wyciag(p, -STYK, STYK, k)
    for z in (-408, -396, -384): rura([(-STYK, 1026, z), (STYK, 1026, z)], 4.6, w.steel, 5)
    pudlo(-STYK, STYK, 1030, 1034, -376, -373, zar2, konce=False)
    for i in range(16):
        x = -STYK + (i + .5) * 118.25; pudlo(x - 9, x + 9, 1008, 1034, -424, -368, marmur if i % 2 else mosiadz, dol=False)
    spoiny((1028, -326), (1056, -304)); spoiny((1056, -304), (1092, -294)); spoiny((1204, -304), (1230, -326)); lampy(1186, -297, 236.5, 8)
    rura([(-STYK, 1112, -283), (STYK, 1112, -283)], 11, w.champagne, 6); rura([(-STYK, 1148, -285), (STYK, 1148, -285)], 9, w.steel, 6)
    for i in range(8): x = -STYK + (i + .5) * 236.5; pudlo(x - 8, x + 8, 1094, 1166, -296, -268, w.graphite, dol=False)


# ── Pasy boczne ──
def pas(y0, lekki, spodek=True, prosta=False):
    srodek = [(-172, -326), (-166, -284), (-84, -284), (-78, -326), (-60, -346), (60, -346), (78, -326), (84, -284), (166, -284), (172, -326)]
    km = [w.graphite, lupek, w.graphite, w.graphite, bazalt, w.graphite, w.graphite, lupek, w.graphite]
    if lekki:                                                                # smukły dźwigar o łódkowym spodzie
        p = [(-226, -372), (-244, -352), (-244, -342), (-236, -339), (-236, -330), (-244, -327), (-242, -312), (-226, -299), (-222, -302), (-204, -302), (-200, -299), (-192, -326)]
        p = p + srodek + [(-a, b) for a, b in p[::-1]]; k = [kosc, marmur, w.graphite, w.graphite, w.graphite, marmur, marmur, marmur, lupek, marmur, w.graphite]; k = k + [bazalt] + km + [bazalt] + k[::-1]
        if spodek: wyciag([(y0 + a, b) for a, b in [(226, -372), (196, -418), (120, -450), (0, -462), (-120, -450), (-196, -418), (-226, -372)]], -STYK, STYK, [kosc, trawertyn, trawertyn, trawertyn, trawertyn, kosc])
    else:
        p = [(-300, -420), (-300, -334), (-284, -306), (-250, -298), (-238, -300), (-230, -326)] + srodek + [(230, -326), (238, -300), (250, -298), (284, -306), (300, -334), (300, -420)]
        k = [kosc, marmur, marmur, mosiadz, w.graphite, bazalt] + km + [bazalt, w.graphite, mosiadz, marmur, marmur, kosc]
    wyciag([(y0 + a, b) for a, b in p], -STYK, STYK, k)
    if lekki:
        for s in (-1, 1):
            balustrada(-STYK, STYK, y0 + s * 219, -302, 8, 11.825 if s > 0 else 23.65, w.steel, mosiadz); spoiny((y0 + s * 244, -352), (y0 + s * 244, -343)); spoiny((y0 + s * 244, -327), (y0 + s * 242, -312)); spoiny((y0 + s * 242, -312), (y0 + s * 226, -299))
            pudlo(-STYK, STYK, *sorted((y0 + s * 236, y0 + s * 238.5)), -337, -333, zar2, konce=False)
        lampy(y0 + 208, -302, 118.25, 6)
    for i in range(20):
        x = -STYK + (i + .5) * KB
        for s in (-1, 1): cewka(x, y0 + s * RB, Z_CEWKI_B, 91, 74, trawertyn, prosta=prosta)
    rura([(-STYK, y0, -340), (STYK, y0, -340)], 20, w.champagne, 8)
    for i in range(10):
        x = -STYK + (i + .5) * 189.2; pudlo(x - 7, x + 7, y0 - 60, y0 + 60, -346, -318, lupek, dol=False); pudlo(x - 9, x + 9, y0 - 24, y0 + 24, -346, -316.5, w.graphite, dol=False)


def zebra_szczeliny():
    """Strona planety: pas wewnętrzny wisi na dwóch smukłych stalowych żebrach i na łęku w osi filarów. Szczelina biegnie wzdłuż toru
    i w pędzie zostaje otwarta: żebra są ciemne, cienkie i rzadkie, a na każdym leży kładka z poręczami."""
    for x in (-315, 315):
        b = bezier((-1396, -430), (-1230, -560), (-960, -640), (-606, -668), 12)[::-1]
        for d in (-13, 13): przemiec(tor_yz(b, x + d), [(1, -5), (1, 5), (-1, 5), (-1, -5)], [marmur, w.titan, w.titan, w.titan], skala=lambda t: (21 - 11 * t, 1))
        for q in b[1:-1:2]: pudlo(x - 13, x + 13, q[0] - 5, q[0] + 5, q[1] - 5, q[1] + 5, w.steel)
        if x > 0:                                                            # kładka tylko na jednym z dwóch żeber
            pudlo(x - 13, x + 13, -1322, -642, -481, -477, w.steel)
            for d in (-12, 12):
                w.beam((x + d, -1322, -467), (x + d, -642, -467), 1.8, mosiadz, n=3)
                for i in range(12): pudlo(x + d - .7, x + d + .7, -1308 + i * 57.2, -1306.6 + i * 57.2, -477, -467, w.steel, dol=False)
            for y in (-1160, -1000, -840): w.beam((x, y, -481), (x, y, min(q[1] for q in b if abs(q[0] - y) < 60) + 12), 6, w.steel, n=6)
            pudlo(x - 20, x + 20, -1348, -1302, -486, -476, lupek); pudlo(x - 20, x + 20, -1348, -1344, -476, -466, mosiadz)
        for d in (-1, 1): w.emit([(x + d * a, y, z) for a, y, z in ((8, -642, -486), (8, -690, -486), (8, -642, -590), (18, -642, -486), (18, -690, -486), (18, -642, -590))], [(0, 1, 2), (5, 4, 3), (1, 4, 5, 2), (0, 3, 4, 1)], kosc)
    for y, r, m in ((-700, 6, w.champagne), (-682, 4, w.steel)): rura([(-STYK, y, -489), (STYK, y, -489)], r, m, 6)


def brzeg_planety():
    """Skraj od planety: niski gzyms, balustrada i cicha lampa; nic nie wystaje ponad −290."""
    pudlo(-STYK, STYK, -1808, -1776, -350, -340, kosc, konce=False); pudlo(-STYK, STYK, -1811, -1808, -348, -343, zar2, konce=False)
    balustrada(-STYK, STYK, -1804, -340, 10, 23.65, w.steel, mosiadz)
    for i in range(8):
        x = -STYK + (i + .5) * 236.5; w.beam((x, -1800, -348), (x, -1716, -424), 12, kosc, 18)


# ── Filary i łęki przyporowe w osi styku przęseł ──
LEK_G = bezier((1117, 150), (1121, 545), (1650, 735), (2660, 735), 24)       # górny łęk: oś
LEK_D = bezier((1182, 250), (1202, 464), (1720, 508), (2660, 508), 20)


def _przekroj_leku(h):                               # połówka: v = 0 w płaszczyźnie styku, −h na licu; dwie kamienne krawędzie i ciemna wnęka
    return [(1, 0), (1, -h * .66), (.86, -h), (.52, -h), (.47, -h * .90), (.42, -h * .62), (-.42, -h * .62), (-.47, -h * .90), (-.52, -h), (-.86, -h), (-1, -h * .66), (-1, 0)]


def filar_i_leki():
    kk = [marmur, marmur, marmur, w.graphite, w.graphite, w.titan, w.graphite, w.graphite, marmur, marmur, kosc]
    k = lambda i, j: kk[i] if kk[i] != marmur or j % 2 == 0 else marmur2
    for s in (-1, 1):
        with lustro_x(s):
            polblok(138, 1007, 1245, -500, -360, kosc, 30); polblok(130, 1010, 1242, -360, -346, w.graphite, 30); polblok(138, 1007, 1245, -346, -300, marmur, 30, 104, 1024, 1228)
            # trzon: dwa kamienne skrzydła i ciemny szyb z windą i przewodem między nimi
            for y0, y1 in ((1032, 1094), (1156, 1218)): polblok(82, y0, y1, -300, 112, marmur, 16)
            polblok(60, 1094, 1156, -300, 112, w.graphite, 0)
            pudlo(STYK - 62, STYK - 59, 1112, 1138, -290, 104, w.glazing)
            for z in range(-280, 100, 47): pudlo(STYK - 70, STYK - 58, 1094, 1156, z, z + 6, kosc)
            pudlo(STYK - 44, STYK, 1028, 1032, -286, 98, w.glazing, konce=False)
            for z in range(-286, 98, 48): pudlo(STYK - 46, STYK, 1026, 1032, z, z + 5, kosc, konce=False)
            polblok(88, 1026, 1224, 112, 124, mosiadz, 20); polblok(88, 1026, 1224, 124, 172, marmur, 24, 108, 1007, 1244); polblok(108, 1007, 1244, 172, 192, kosc, 30)
            with przesun(STYK): przemiec(tor_yz(LEK_G), _przekroj_leku(70), k, zam=False, skala=lambda t: (98 - 42 * min(1, t * 1.5), 1))
            with przesun(STYK): przemiec(tor_yz(LEK_D), _przekroj_leku(44), k, zam=False, skala=lambda t: (33, 1))
            for d in (-34, -6):                                              # schody serwisowe na grzbiecie łęku
                t = [(STYK + d, o[1] + e[1] * (98 - 42 * min(1, i / 24 * 1.5) + 9), o[2] + e[2] * (98 - 42 * min(1, i / 24 * 1.5) + 9)) for i, (o, e, _) in enumerate(tor_yz(LEK_G))][5:]
                for a, b in zip(t[::2], t[2::2]): w.beam(a, b, 1.8, mosiadz, n=3); w.beam(a, (a[0], a[1], a[2] - 9), 1.8, w.steel, n=3)
            for u in (-.22, 0, .22):                                         # cięgna we wnęce górnego łęku
                przemiec([((STYK - 50, o[1] + e[1] * u * 70, o[2] + e[2] * u * 70), e, f) for o, e, f in tor_yz(LEK_G)], [(-4, 0), (0, -5), (4, 0)], w.steel if u else w.champagne, zam=False)
            for j in range(4, 19, 2):                                        # kolumienki między łękami
                y, z = LEK_D[j]; g = min(LEK_G, key=lambda q: abs(q[0] - y)); dz = 98 - 42 * min(1, LEK_G.index(g) / 24 * 1.5)
                w.beam((STYK - 20, y, z + 28), (STYK - 20, y, g[1] - dz * .9), 13, marmur, n=6); pudlo(STYK - 32, STYK - 8, y - 11, y + 11, z + 28, z + 40, kosc)
            # głowica na ramieniu filara: obciążnik i smukły maszt światła pozycyjnego
            polblok(52, 1034, 1142, 192, 330, marmur, 18); polblok(60, 1026, 1150, 330, 344, mosiadz, 18); polblok(52, 1036, 1140, 344, 402, kosc, 18, 26, 1062, 1114)
            pudlo(STYK - 55, STYK - 51, 1062, 1114, 214, 318, w.glazing); pudlo(STYK - 26, STYK, 1030, 1035, 214, 318, w.glazing, konce=False)
            polblok(7, 1078, 1098, 402, 640, w.steel, 0, 2.5, 1085, 1091); polblok(9, 1080, 1096, 560, 570, w.brass, 0); polblok(5, 1083, 1093, 640, 650, czerwien, 0)


# ── Wielka arkada i obręcz ──
ZL, RX, RZ, GA = 40.0, 781.0, 690.0, 84.0            # nasada, półosie w świetle i grubość pierścienia wielkiego łuku
ZB = ZL + RZ + GA                                    # spód belkowania


def _archiwolta(tor, y0, y1, gr, wyst=12):
    a, b = y0 - wyst, y1 + wyst; g = gr
    pr = [(0, y0 + 6), (0, y1 - 6), (.12 * g, y1 + 4), (.50 * g, y1 + 4), (.60 * g, y1 - 6), (.70 * g, b), (g, b), (g, a), (.70 * g, a), (.60 * g, y0 + 6), (.50 * g, y0 - 4), (.12 * g, y0 - 4)]
    def k(i, j):
        if i in (3, 4, 8, 9): return w.graphite
        if i == 6: return trawertyn
        if i in (5, 7): return marmur
        return marmur if j % 2 else kosc
    przemiec(tor, pr, k)


def _kregi_pachwiny(n=3, xp=838.0):
    """Kręgi styczne do łuku, do belki i do siebie nawzajem: odciążają pachwinę zamiast pełnej ściany."""
    el = [((RX + GA) * cos(a), ZL + (RZ + GA) * sin(a)) for a in (i * pi / 720 for i in range(361))]
    wyn, kr = [], (xp, None)
    for i in range(n):
        naj = None
        for q in range(400, 20, -1):
            r = q * .5; z = ZB - r
            x = xp - r if not wyn else wyn[-1][0] - sqrt(max(0, (wyn[-1][2] + r) ** 2 - (wyn[-1][1] - z) ** 2))
            if min(hypot(x - a, z - b) for a, b in el) >= r: naj = (x, z, r); break
        if naj: wyn.append(naj)
    return wyn


KREGI = _kregi_pachwiny()


def _krag(x, z, r, g, y0, y1, n, m):
    t = tor_xz(x, z, r, r, 2 * pi, 0, n); przemiec(t, [(0, y0), (-.55 * g, y0 - 6), (-g, y0 + 14), (-g, y1 - 14), (-.55 * g, y1 + 6), (0, y1)], m, zam=False)


def arkada_gorna(lukiem=True):
    if lukiem:
        tor = tor_xz(0, ZL, RX, RZ, pi, 0, 41); _archiwolta(tor, Y0, Y1, GA)
        for y, m in ((Y0 + 22, zar), (Y1 - 34, zar2)): przemiec([((o[0] - e[0] * 2, y, o[2] - e[2] * 2), e, f) for o, e, f in tor], [(0, 0), (0, 12)], m, zam=False)
        for s in (-1, 1):
            for i, (x, z, r) in enumerate(KREGI):
                _krag(s * x, z, r, 20 - 5 * i, Y0 + 14, Y1 - 14, (32, 22, 16)[i], [kosc, marmur, trawertyn, marmur, kosc])
                if i == 0: przemiec(tor_xz(s * x, z, r - 21, r - 21, 2 * pi, 0, 32), [(0, Y0 + 40), (0, Y0 + 47)], zar2, zam=False)
        zwornik()
    for s in (-1, 1):
        with lustro_x(s):
            polblok(204, 2560, 2896, -184, -104, kosc, 34); polblok(196, 2568, 2888, -104, -92, w.graphite, 34); polblok(196, 2568, 2888, -92, -8, marmur, 34, 172, 2588, 2872)
            polblok(164, 2596, 2864, -8, 4, mosiadz, 26); polblok(170, 2590, 2870, 4, 40, marmur, 26, 188, 2574, 2886); polblok(188, 2574, 2886, 40, 54, kosc, 26)
            # filar: dwa kamienne skrzydła, między nimi szyb wind z oknami, od kosmosu skarpa
            for y0, y1 in ((2584, 2662), (2798, 2884)): polblok(108, y0, y1, 54, ZB, marmur, 20)
            polblok(88, 2662, 2798, 54, ZB, kosc, 0)
            for y0, y1 in ((2672, 2690), (2770, 2788)): pudlo(STYK - 91, STYK - 87, y0, y1, 80, ZB - 40, w.glazing)
            polblok(94, 2708, 2752, 54, ZB - 60, marmur, 12); polblok(100, 2702, 2758, ZB - 60, ZB - 44, mosiadz, 12)
            for z in range(100, 780, 67): pudlo(STYK - 93, STYK - 86, 2662, 2798, z, z + 9, marmur)
            for y0, y1 in ((2576, 2670), (2790, 2892)): polblok(116, y0, y1, ZB - 26, ZB - 6, marmur, 22)
            for y0, y1, u in ((2578, 2584, -1), (2884, 2890, 1)):
                pudlo(STYK - 40, STYK, y0, y1, 100, ZB - 40, w.glazing, konce=False)
                for z in range(100, 800, 67): pudlo(STYK - 44, STYK, y0 - (3 if u < 0 else 0), y1 + (3 if u > 0 else 0), z, z + 6, kosc, konce=False)
    obrecz()


def zwornik():
    """Rzeźbiony zwornik: stopniowany klin z tarczą, na niej gwiazda Terra Novy; po bokach woluty schodzące na archiwoltę."""
    zc = ZL + RZ + 50
    for y, u in ((Y0 - 12, -1), (Y1 + 12, 1)):
        with ramka(lambda x, yy, z, y=y, u=u: (x, y + u * z, yy), u > 0):
            for a, b, z0, z1, g, m in ((50, 76, ZL + RZ - 16, ZB + 34, 24, marmur), (38, 58, ZL + RZ + 2, ZB + 24, 34, kosc)):
                w.emit([(-a, z0, 0), (a, z0, 0), (b, z1, 0), (-b, z1, 0), (-a, z0, g), (a, z0, g), (b, z1, g), (-b, z1, g)], [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7), (2, 3, 7, 6)], m)
            pierscien(0, zc + 6, 36, 27, 34, mosiadz, 24); pierscien(0, zc + 6, 35, 0, 27, lapis, 24)
            for i in range(8):
                a = i * pi / 4 + pi / 2; r = 25 if i % 2 == 0 else 15; q = .36
                w.emit([(0, zc + 6, 44), (7 * cos(a - q), zc + 6 + 7 * sin(a - q), 37), (r * cos(a), zc + 6 + r * sin(a), 37), (7 * cos(a + q), zc + 6 + 7 * sin(a + q), 37)], [(0, 1, 2), (0, 2, 3)], w.brass)
            for s in (-1, 1):                                                # woluty: zwinięty koniec i ramię po łuku
                t = [((s * (78 + 74 * q), ZL + RZ + 78 - 24 * q ** 2, 12), (0, 1, 0), (0, 0, 1)) for q in (0, .25, .5, .75, 1)]
                przemiec(t, [(-13, -12), (-13, 8), (-4, 15), (8, 15), (13, 8), (13, -12)], [kosc, marmur, marmur, marmur, kosc], zam=False, skala=lambda q: (1.15 - .7 * q, 1 - .3 * q))
                x, z = s * 86, ZL + RZ + 98
                pierscien(x, z, 19, 0, 7, mosiadz, 10); pierscien(x, z, 17, 7, 19, marmur, 16)


ZT = ZB + 104                                        # wierzch obręczy


def obrecz(x0=-STYK, x1=STYK):
    """Belkowanie: cięgna obręczy w bocznych wnękach, a w korycie, gdzie rzymski akwedukt miał wodę, płynie prąd całego ringu."""
    for y, s in ((Y0, -1), (Y1, 1)):
        p = [(0, 0), (12, 0), (12, 16), (18, 18), (18, 26), (-4, 30), (-4, 66), (20, 70), (20, 78), (34, 86), (34, 96), (24, 104), (-6, 104), (-30, 96)]
        k = [kosc, marmur, marmur, marmur, w.graphite, w.graphite, w.graphite, kosc, marmur, marmur, marmur, marmur, kosc]
        q = [(y + s * a, ZB + b) for a, b in p]
        if s > 0: q, k = q[::-1], k[::-1]
        wyciag(q, x0, x1, k)
        for i, z in enumerate((38, 48, 58)): rura([(x0, y + s * 7, ZB + z), (x1, y + s * 7, ZB + z)], 5, w.steel if i != 1 else w.champagne, 6)
        a, b = sorted((y + s * 2, y + s * 9)); pudlo(x0, x1, a, b, ZB - 5, ZB, zar2, konce=False)
        n = max(1, round((x1 - x0) / 118.25))
        for i in range(n):
            x = x0 + (i + .5) * (x1 - x0) / n; a, b = sorted((y - s * 4, y + s * 17)); pudlo(x - 10, x + 10, a, b, ZB + 28, ZB + 72, marmur if i % 2 else mosiadz, dol=False)
        balustrada(x0, x1, y + s * 22, ZT, 9, 23.65, w.steel, mosiadz)
    ym = (Y0 + Y1) / 2; plyta(x0, x1, Y0 + 28, Y1 - 28, ZT - 8, lupek)
    for s in (-1, 1):                                                        # dwie skorupy nad korytem: między nimi świeci szczelina
        q = [(ym + s * a, ZT + b) for a, b in ((50, -8), (50, 8), (44, 22), (30, 34), (15, 38), (12, 34), (12, 4))]; k = [kosc, marmur, marmur, marmur, mosiadz, w.graphite]
        if s > 0: q, k = q[::-1], k[::-1]
        wyciag(q, x0, x1, k)
    if x1 - x0 > 1000:
        for d in (-1, 1): spoiny((ym + d * 50.6, ZT - 6), (ym + d * 50.6, ZT + 8), AR, lupek, .9); spoiny((ym + d * 50.4, ZT + 8.4), (ym + d * 44.4, ZT + 22.6), AR, lupek, .9); spoiny((ym + d * 44.2, ZT + 22.6), (ym + d * 30, ZT + 34.6), AR, lupek, .9); spoiny((ym + d * 30, ZT + 34.6), (ym + d * 15, ZT + 38.6), AR, lupek, .9)
    plyta(x0, x1, ym - 12, ym + 12, ZT + 16, prad)
    n = max(1, round((x1 - x0) / 236.5))
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n
        przemiec(tor_yz([(ym - a, ZT + b) for a, b in ((52, -6), (52, 10), (45, 25), (30, 38), (0, 42), (-30, 38), (-45, 25), (-52, 10), (-52, -6))][::1], x), [(-2, -6), (3, -4), (3, 4), (-2, 6)], [marmur, braz, marmur], zam=False)


def arkada_dolna():
    """Dolne piętro akweduktu: niesie tor od spodu, stopy spina dolna obręcz."""
    zs, rx, rz, y0, y1 = -1540.0, 736.0, 850.0, 2636.0, 2832.0
    tor = tor_xz(0, zs, rx, rz, pi, 0, 31); _archiwolta(tor, y0, y1, 104, 14)
    z = [((o[0] + e[0] * 100, 0, o[2] + e[2] * 100), e, f) for o, e, f in tor]; z = [((-STYK, 0, zs), None, None)] + [q for q in z if abs(q[0][0]) < STYK] + [((STYK, 0, zs), None, None)]
    sciana_nad_lukiem(z, -596, y0, trawertyn, -1); sciana_nad_lukiem(z, -596, y1, kosc, 1)
    przemiec([((o[0] - e[0] * 2, y1 - 26, o[2] - e[2] * 2), e, f) for o, e, f in tor], [(0, 0), (0, 13)], zar2, zam=False)
    for s in (-1, 1):
        with lustro_x(s):
            polblok(250, 2560, 2898, -2060, -1960, kosc, 40); polblok(240, 2570, 2890, -1960, -1944, w.graphite, 40); polblok(244, 2570, 2896, -1944, -1600, marmur, 40, 214, 2592, 2880)
            polblok(206, 2598, 2872, -1600, -1586, mosiadz, 30); polblok(212, 2594, 2880, -1586, -1540, marmur, 30, 230, 2580, 2894)
            for a, b in ((-1540, -1000), (-988, -596)): polblok(116, 2820, 2888, a, b, marmur, 18, 106, None, 2880)
            pudlo(STYK - 40, STYK, 2882, 2892, -1500, -620, w.glazing, konce=False)
            for q in range(-1490, -620, 67): pudlo(STYK - 44, STYK, 2882, 2895, q, q + 7, kosc, konce=False)
            polblok(200, 2600, 2860, -2230, -2060, kosc, 40, 250, 2560, 2898, gora=False); polblok(40, 2700, 2760, -2380, -2230, w.titan, 12, 200, 2600, 2860, gora=False, dol=True)
            pudlo(STYK - 30, STYK, 2712, 2748, -2392, -2380, bursztyn)
            with ramka(lambda x, yy, z: (x + 700, y1 + z, yy - 760), True):
                pierscien(0, 0, 9, 70, 90, marmur, 28); pierscien(0, 0, 4, 0, 72, w.vent, 28)
                for i in range(4): a = i * pi / 4; w.beam((-70 * cos(a), -70 * sin(a), 9), (70 * cos(a), 70 * sin(a), 9), 5, w.titan)
    pudlo(-STYK, STYK, 2650, 2800, -2030, -1986, w.titan, konce=False)
    for y in (2668, 2696, 2724, 2752, 2780): rura([(-STYK, y, -1974), (STYK, y, -1974)], 13, w.steel, 6)
    balustrada(-STYK, STYK, 2806, -1986, 10, 47.3, w.steel, mosiadz)


def pas_posredni():
    """Ściana między piętrami arkady na wysokości toru: dwie kondygnacje warsztatów z oknami i ganek od kosmosu."""
    p = [(2556, -760), (2500, -700), (2500, -560), (2566, -540), (2566, -300), (2552, -290), (2552, -200), (2604, -184), (2850, -184), (2894, -194), (2898, -204), (2898, -214), (2870, -232), (2870, -318), (2862, -318), (2862, -404), (2896, -420), (2898, -432), (2898, -440), (2866, -458), (2866, -560), (2890, -574), (2890, -596), (2832, -616), (2636, -616), (2556, -760)]
    k = [w.titan, w.titan, kosc, w.glazing, kosc, marmur, marmur, lupek, marmur, marmur, kosc, w.graphite, kosc, w.glazing, w.glazing, marmur, marmur, kosc, w.graphite, w.glazing, marmur, marmur, kosc, w.titan, w.titan]
    wyciag(p, -STYK, STYK, k)
    pudlo(-STYK, STYK, 2864, 2870, -412, -407, zar2, konce=False)
    arkada(-STYK, 32, AR, 2886, 14, -418, -352, -232, 40, marmur, kabina3, strona=1, seg=6, prog=.45); plyta(-STYK, STYK, 2863, 2872, -326, zar); plyta(-STYK, STYK, 2873, 2885, -322, zar)
    for i in range(16): x = -STYK + (i + .5) * 118.25; pudlo(x - 8, x + 8, 2866, 2882, -560, -458, kosc, dol=False)
    balustrada(-STYK, STYK, 2892, -194, 10, 23.65, w.steel, mosiadz)


# ── Galeria obsługi toru ──
def galeria():
    wyciag([(1866, -430), (1866, -268), (1858, -262), (1858, -250), (1914, -250)], -STYK, STYK, [trawertyn, marmur, marmur, lupek])
    arkada(-STYK, 32, AR, 1872, 30, -250, -178, -112, 41, marmur, kabina3, seg=8, prog=.42)
    wyciag([(1926, -250), (1926, -186)], -STYK, STYK, w.glazing); wyciag([(1926, -186), (1922, -182), (1922, -176), (1926, -172), (1926, -116)], -STYK, STYK, [marmur, marmur, marmur, kabina2]); plyta(-STYK, STYK, 1903, 1926, -140, zar); plyta(-STYK, STYK, 1874, 1902, -124, zar)
    gzyms(-STYK, STYK, 1872, -112, 20, 34, -1, marmur, kosc, w.graphite)
    plyta(-STYK, STYK, 1853, 1950, -78, lupek); balustrada(-STYK, STYK, 1857, -78, 10, 11.825, w.steel, mosiadz)
    # druga kondygnacja, cofnięta: wysokie arkady z oknami w głębi
    arkada(-STYK, 32, AR, 1936, 16, -78, 18, 74, 43, kosc, marmur, seg=6, rz=24); wyciag([(1953, -78), (1953, 74)], -STYK, STYK, w.glazing)
    for z in (-42, -4): pudlo(-STYK, STYK, 1948, 1953, z - 2, z + 2, marmur, konce=False)
    for i in range(16): x = -STYK + i * 118.25; pudlo(x - 7, x + 7, 1926, 1938, -78, 74, marmur, dol=False) if i else None
    spoiny((1935.6, 30), (1935.6, 74), AR, w.graphite, 1.0, faza=0.0)
    gzyms(-STYK, STYK, 1940, 72, 30, 30, -1, marmur, kosc, w.graphite)
    pudlo(-STYK, STYK, 1912, 1917, 96, 101, zar2, konce=False)
    # dach: promenada, wąski ogród, przeszklony pasaż
    wyciag([(1914, 102), (2030, 102), (2036, 107), (2110, 107), (2116, 102), (2196, 102)], -STYK, STYK, [lupek, kosc, zielen, kosc, lupek])
    for i in range(32):
        x = -STYK + (i + .5) * AR + 9 * sin(i * 5.1); r = 11 + 5 * sin(i * 2.4); m = w.foliage if i % 3 else zielen; w.drum(x, 2073 + 20 * sin(i * 1.7), 107, r * .6, r * .7, m, 6, r); w.drum(x, 2073 + 20 * sin(i * 1.7), 107 + r * .7, r, r * .8, m, 6, r * .45)
    wyciag([(2196, 102), (2196, 168), (2186, 172), (2186, 182), (2204, 186)], -STYK, STYK, [w.glazing, kosc, marmur, marmur])
    pk = [(2330 - 128 * cos(pi * i / 12), 184 + 104 * sin(pi * i / 12)) for i in range(13)]
    wyciag(pk, -STYK, STYK, w.szklo_ogrodu)
    for i in range(32):
        x = -STYK + (i + .5) * AR; t = tor_yz(pk[::2], x); h = 2.6 if i % 4 else 7
        przemiec(t, [(-1, -h), (5, -h), (5, h), (-1, h)], kosc if i % 4 else marmur, zam=False)
    pudlo(-STYK, STYK, 2322, 2338, 286, 295, marmur, konce=False)
    # ściana tylna, widoczna od kosmosu przez wielkie łuki: trzy pasy okien, stropy i pilastry
    wyciag([(2458, 188), (2482, 184), (2482, 168), (2470, 160), (2470, 78), (2478, 74), (2478, 62), (2470, 58), (2470, -30), (2478, -34), (2478, -46), (2470, -50), (2470, -140), (2486, -146), (2486, -166), (2470, -176), (2470, -540)], -STYK, STYK,
           [marmur, marmur, kosc, w.glazing, marmur, marmur, kosc, w.glazing, marmur, marmur, kosc, w.glazing, marmur, marmur, w.graphite, trawertyn])
    for i in range(32): x = -STYK + (i + .5) * AR; pudlo(x - (9 if i % 2 else 5), x + (9 if i % 2 else 5), 2468, 2480, -140, 160, marmur if i % 2 else kosc, dol=False)
    for i in range(4):                                                       # wagoniki obsługi na belce oporowej i na dachu galerii
        x = -STYK + 190 + i * 473 + 60 * sin(i * 3.1)
        for y, z in ((1130, -272), (1956, 102)):
            xx = x + (140 if z > 0 else 0); w.block(xx, y, z + 1.5, 34, 11, 11, marmur, 3, 2); pudlo(xx - 15, xx + 15, y - 6, y + 6, z + 6, z + 9.5, kabina); pudlo(xx + 16, xx + 17.6, y - 4, y + 4, z + 3, z + 5, w.polar)


def spod():
    """Spód: skorupa koryta, poprzeczny łęk nośny od stopy arkady do pasa przy planecie i kolumny pod torem."""
    wyciag([(2500, -700), (1900, -700), (1250, -760), (1006, -790), (700, -800), (-300, -800), (-520, -780), (-600, -760)], -STYK, STYK, [w.titan, w.titan, w.graphite, kosc, w.titan, kosc, w.titan])
    l = bezier((2620, -1900), (2380, -1120), (1000, -900), (-1420, -440), 26)
    for s in (-1, 1):
        with lustro_x(s):
            with przesun(STYK): przemiec(tor_yz(l), [(1, 0), (1, -50), (.7, -66), (-.7, -66), (-1, -50), (-1, 0)], lambda i, j: (marmur, marmur, w.titan, kosc, trawertyn)[i] if j < 17 else (marmur, kosc, w.titan, w.titan, w.titan)[i], zam=False, skala=lambda t: (120 - 90 * t, 1 - .68 * t))
            for j in (3, 5, 7, 9, 11, 13, 15, 17):
                y, z = l[j]; w.beam((STYK - 26, y, z + 60), (STYK - 26, y, -700), 26, kosc, n=6)


# ── Przęsło wyróżnione: rozeta. Pierścień Ø 1400 m, w który wpływa prąd z koryta: zasobnik energii dla kolejnych przęseł ──
CR, RR = 690.0, 690.0                                # środek i promień zewnętrzny pierścienia


def rozeta():
    pel = lambda r, n=64: tor_xz(0, CR, r, r, 2 * pi, 0, n); ya, yb = 2606.0, 2854.0
    # pierścień: dwa kamienne policzki, między nimi ciemna komora z uzwojeniem i świecącą szczeliną od środka
    for a, b in ((ya, 2682), (2778, yb)):
        przemiec(pel(RR), [(0, a + 8), (-14, a), (-70, a), (-82, a + 14), (-82, b - 8), (-70, b), (0, b)], lambda i, j: (marmur if j % 2 else marmur2) if i < 5 else w.graphite if i == 5 else kosc)
    przemiec(pel(RR - 16), [(0, 2680), (0, 2780)], w.titan, zam=False); przemiec(pel(RR - 52), [(0, 2780), (0, 2680)], w.graphite, zam=False)
    przemiec(pel(RR - 56), [(0, 2756), (0, 2704)], prad, zam=False)
    for i in range(32):                                                      # obejmy uzwojenia
        a = (i + .5) * pi / 16; c, s = cos(a), sin(a); p = lambda r: (c * r, 2730, CR + s * r); w.beam(p(RR - 88), p(RR + 12), 34 if i % 4 else 60, kosc if i % 4 else marmur, 262)
        if i % 4 == 0:
            for d in (-22, 22): w.beam((c * (RR + 8) - s * d, 2730, CR + s * (RR + 8) + c * d), (c * (RR + 18) - s * d, 2730, CR + s * (RR + 18) + c * d), 7, mosiadz, 266)
    # maswerk: dwanaście kręgów, pierścień wewnętrzny i szprychy cięgien do piasty
    przemiec(pel(330, 48), [(-8, 2700), (-8, 2760), (8, 2760), (8, 2700)], [marmur, kosc, marmur, kosc])
    for i in range(12):
        a = (i + .5) * pi / 6; c, s = cos(a), sin(a); x, z = 468 * c, CR + 468 * s
        t = tor_xz(x, z, 121, 121, 2 * pi, 0, 28); przemiec(t, [(0, 2694), (-9, 2688), (-16, 2700), (-16, 2760), (-9, 2772), (0, 2766)], [marmur, marmur, kosc, marmur, marmur, trawertyn])
        for q in range(4):                                                   # czwórliść: cztery łuki w każdym kręgu
            g = q * pi / 2 + a; xx, zz = x + 60 * cos(g), z + 60 * sin(g); przemiec(tor_xz(xx, zz, 47, 47, g + 1.95, g - 1.95, 8), [(-4, 2712), (-4, 2748), (4, 2748), (4, 2712)], [marmur, trawertyn, marmur, trawertyn])
        for d in (-.035, .035): b = a + pi / 12 + d; w.beam((334 * cos(b), 2730, CR + 334 * sin(b)), (604 * cos(b), 2730, CR + 604 * sin(b)), 7, w.steel, n=6)
        for d in (-.05, .05): w.beam((58 * cos(a + d), 2730, CR + 58 * sin(a + d)), (322 * cos(a + d * .2), 2730, CR + 322 * sin(a + d * .2)), 5, w.steel, n=5)
    for y, u in ((2690, -1), (2770, 1)):
        with ramka(lambda x, yy, z, y=y, u=u: (x, y + u * z, CR + yy), u > 0):
            pierscien(0, 0, 0, 30, 62, marmur, 24); pierscien(0, 0, 2, 24, 32, mosiadz, 24); pierscien(0, 0, -4, 0, 26, prad, 20)
    przemiec(tor_xz(0, CR, 62, 62, 2 * pi, 0, 24), [(0, 2690), (0, 2770)], kosc, zam=False)
    # ramiona: łuki od filarów podtrzymują pierścień jak dłonie, pod nim cokół z rozdzielnią
    for s in (-1, 1):
        with lustro_x(s):
            b = bezier((790, 40), (770, 330), (560, 60), (190, 14), 16)
            t = [((x, 0, z), (e[1], 0, e[2]), (0, 1, 0)) for (x, z), (_, e, _) in zip(b, tor_yz(b))]
            przemiec(t, [(-46, 2640), (-60, 2652), (-60, 2808), (-46, 2820), (30, 2820), (30, 2640)], [marmur, kosc, marmur, marmur, trawertyn, marmur])
            obrecz(666, STYK)
    pudlo(-560, 560, 2628, 2832, -184, -40, kosc, dol=False); pudlo(-580, 580, 2616, 2844, -40, -20, marmur); pudlo(-300, 300, 2650, 2810, -20, 26, w.titan, dol=False)
    for x in range(-480, 500, 120): pudlo(x - 40, x + 40, 2622, 2838, -150, -60, w.glazing)
    # maszt pozycyjny na szczycie
    for a in (pi / 2,): w.beam((0, 2730, CR + RR + 10), (0, 2730, CR + RR + 60), 60, marmur, 150); w.drum(0, 2730, CR + RR + 60, 9, 150, w.steel, 6, 3); w.drum(0, 2730, CR + RR + 206, 7, 14, czerwien, 6)


def belweder():
    """Punkt widokowy nad planetą: owalna kopuła wysunięta pod pasem jachtów."""
    x, y = 0, -1880
    for z, a, h, b, m in ((-416, 40, 44, 96, trawertyn), (-372, 100, 20, 112, marmur), (-352, 112, 6, 112, mosiadz), (-346, 96, 18, 96, w.glazing), (-328, 102, 5, 102, marmur), (-323, 94, 20, 56, w.szklo_ogrodu), (-303, 56, 6, 46, marmur)): w.drum(x, y, z, a, h, m, 28, b, sy=.8)
    pudlo(-46, 46, -1810, -1774, -404, -340, kosc)


def przeslo(wyroznione=False):
    posadzka(); cewki_glowne(); szyna_zbiorcza(); pole_oporowe(); belka_oporowa(); pas(1550, False); pas(-1550, True); zebra_szczeliny(); brzeg_planety()
    filar_i_leki(); arkada_dolna(); pas_posredni(); galeria(); spod()
    if wyroznione:
        global obrecz; o_, obrecz = obrecz, lambda *a: None
        arkada_gorna(False); obrecz = o_; rozeta(); belweder()
    else: arkada_gorna()
    return gotowe('Akwedukt · przęsło z rozetą' if wyroznione else 'Akwedukt · przęsło', 'wyroznione' if wyroznione else 'przeslo')


def odcinek_rampy():
    """Ćwierć przęsła samej posadzki z cewkami: na rampie oś jest zakrzywiona, więc odcinki są krótkie (473 m)."""
    with ramka(lambda x, y, z: (x * .25, y, max(z, -690))): posadzka(True, False)
    with ramka(lambda x, y, z: (x * .25, y, z)): szyna_zbiorcza(2)
    for i in range(4):
        x = -236.5 + (i + .5) * KC; cewka(x, RYP, Z_CEWKI, 115, 188, trawertyn, prosta=True); cewka(x, RYL, Z_CEWKI, 115, 132, trawertyn, prosta=True)
    for x in (-118.25, 118.25): pudlo(x - 24, x + 24, 484, 1000, -508, -476, kosc, dol=False)
    wyciag([(1006, -508), (1006, -690), (-600, -690)], -236.5, 236.5, [marmur, w.titan]); wyciag([(-1006, -560), (-1006, -500), (-990, -494), (-640, -494), (-640, -560)], -236.5, 236.5, [w.titan, kosc, bazalt, w.titan])
    for x in (-118.25, 118.25): pudlo(x - 15, x + 15, -988, -644, -496, -474, kosc, dol=False)
    return gotowe('Akwedukt · odcinek rampy', 'rampa')
