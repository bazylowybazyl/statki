# AKWEDUKT · odkryty tor: otoczenie kling „Struny” przed miastem B. Od planety ku kosmosowi: smukłe stalowe żebra do pasa jachtów,
# klinga główna w siodle kamiennego łęku, prześwit z żebrami oporowymi i zasobnikami, belka z rzędem filarów, łęki przeskakujące
# nad pasem zewnętrznym, galeria ze szklanym pasażem, wielka arkada z obręczą i co cztery przęsła rozeta.
# Droga siły odśrodkowej: klinga główna → żebra oporowe → belka → filar → podwójny łęk → filar arkady → obręcz; szyna oporowa pasa
# zewnętrznego opiera się wprost o cokół galerii. Wszystko razem stoi na łęku nośnym od stopy arkady.
# Forma z koncepcji „Akwedukt” (ak_przeslo.py). Zmieniło się to, czego wymagają klingi i pęd: zniknęła posadzka między pasami
# (prześwity są wolne), żebra stoją co 631 m, maszty zastąpiły kamienne sterczyny, a rozeta ma poziome pokłady i wielkie oko.
import random
import numpy as np
from akwedukt_bryly import *
import szyny
import zielen as ZI

Y0, Y1 = 2652.0, 2808.0                              # lica wielkiej arkady
AR = 59.125                                          # moduł arkad i okien galerii
X_ZEBER = (-315.0, 315.0)                            # żebra między łękami: razem z łękiem w styku co 631 m
YB = 1126.0                                          # oś belki oporowej i filarów


# ── Bryły tego odcinka ──
def plat(x0, x1, gora, dol, m, m_g=None, m_d=None, konce=True):
    """Tarcza w płaszczyźnie YZ grubości x0…x1 między łamanymi `gora` i `dol` (tyle samo punktów, Y rosnąco)."""
    for (a, b), (c, d) in zip(zip(gora, dol), zip(gora[1:], dol[1:])):
        czworokat((x1, *b), (x1, *d), (x1, *c), (x1, *a), m); czworokat((x0, *d), (x0, *b), (x0, *a), (x0, *c), m)
        czworokat((x0, *a), (x1, *a), (x1, *c), (x0, *c), m_g or m); czworokat((x1, *b), (x0, *b), (x0, *d), (x1, *d), m_d or m)
    if konce: czworokat((x0, *dol[0]), (x1, *dol[0]), (x1, *gora[0]), (x0, *gora[0]), m); czworokat((x1, *dol[-1]), (x0, *dol[-1]), (x0, *gora[-1]), (x1, *gora[-1]), m)


def strop(x0, x1, y0, y1, z, m): czworokat((x0, y1, z), (x1, y1, z), (x1, y0, z), (x0, y0, z), m)      # jak `plyta`, ale licem w dół


def zabki(x0, x1, y0, y1, z0, z1, krok, m):
    """Kostki pod gzymsem: lica od toru, spody i boki."""
    n = round((x1 - x0) / krok); a = krok * .29
    for i in range(n):
        x = x0 + (i + .5) * krok; w.emit([(x - a, y0, z0), (x + a, y0, z0), (x + a, y0, z1), (x - a, y0, z1), (x - a, y1, z0), (x + a, y1, z0), (x + a, y1, z1), (x - a, y1, z1)], [(0, 1, 2, 3), (4, 5, 1, 0), (1, 5, 6, 2), (4, 0, 3, 7)], m)


def brzuch(y, wejscie=8.0, pas='glowna'): return (y, szyny.brzeg(pas, y)[0] + wejscie)      # punkt `wejscie` metrów w głębi klingi


def sterczyna(y, z, h, r, polowa=True):
    """Kamienna sterczyna zamiast masztu: zwęża się do szpica, więc w pędzie rozpływa się bez prostokątnej smugi. Światło
    pozycyjne to niska opaska u jej nasady."""
    f = (lambda *a, **k: polblok(a[0], y - a[0], y + a[0], *a[1:], **k)) if polowa else None
    f(r * 1.5, z, z + 5, mosiadz, r * .4); f(r * 1.25, z + 5, z + 13, czerwien, r * .4); f(r * 1.5, z + 13, z + 19, kosc, r * .4, dol=True)
    s = [(z + 19, r), (z + 19 + h * .42, r * .62), (z + 19 + h, r * .05)]
    for (a, ra), (b, rb) in zip(s, s[1:]): polblok(ra, y - ra, y + ra, a, b, marmur, ra * .3, rb, y - rb, y + rb, gora=False)
    polblok(r * .84, y - r * .84, y + r * .84, z + 19 + h * .40, z + 19 + h * .44, mosiadz, r * .3, dol=True)


# ── Belka oporowa z filarami ──
def belka(sk=.72, kil=True, dol=-508.0):
    """Ciągła belka: opierają się o nią żebra, z niej wyrastają filary. Na odkrytym torze smukła, z łódkowym spodem i niebem po
    obu stronach; w nawie (sk = 1, bez kilu) stoi na posadzce."""
    f = lambda y: YB + (y - 1125) * sk
    p = [(1006, dol), (1006, -452), (1016, -436), (1016, -424), (1034, -420), (1034, -372), (1014, -368), (1014, -352), (1028, -326), (1056, -304), (1092, -294), (1168, -294), (1204, -304), (1230, -326), (1244, -352), (1244, -420), (1236, -428), (1236, -440), (1244, -448), (1244, dol)]
    k = [kosc, marmur, marmur, w.graphite, w.graphite, w.graphite, marmur, marmur, marmur, kosc, w.titan, kosc, marmur, marmur, kosc, marmur, w.graphite, marmur, kosc]
    if kil: p += [(1226, -560), (1176, -640), (1074, -640), (1024, -560), (1006, dol)]; k += [marmur, trawertyn, w.titan, trawertyn, marmur]
    wyciag([(f(y), z) for y, z in p], -STYK, STYK, k)
    for z in (-408, -396, -384): rura([(-STYK, f(1026), z), (STYK, f(1026), z)], 4.6, w.steel, 5)
    pudlo(-STYK, STYK, f(1030), f(1034), -376, -373, zar2, konce=False)
    for i in range(16):
        x = -STYK + (i + .5) * 118.25; pudlo(x - 9, x + 9, f(1008), f(1034), -424, -368, marmur if i % 2 else mosiadz, dol=False)
    spoiny((f(1028), -326), (f(1056), -304)); spoiny((f(1056), -304), (f(1092), -294)); spoiny((f(1204), -304), (f(1230), -326)); lampy(f(1186), -297, 236.5, 8)
    a, b = (1106, 1140) if kil else (1112, 1148); rura([(-STYK, f(a), -283), (STYK, f(a), -283)], 11, w.champagne, 6); rura([(-STYK, f(b), -285), (STYK, f(b), -285)], 9, w.steel, 6)
    for i in range(8): x = -STYK + (i + .5) * 236.5; pudlo(x - 8, x + 8, f(1090), f(1160), -296, -268, w.graphite, dol=False)
    if kil:                                                                  # od pasa zewnętrznego: okna warsztatów pod gzymsem i linia pod nimi
        wyciag([(f(1244) + .6, -456), (f(1244) + .6, -500)], -STYK, STYK, w.glazing); pudlo(-STYK, STYK, f(1244), f(1244) + 4, -508, -504, zar2, konce=False)
        balustrada(-STYK, STYK, f(1052), -305, 8, 23.65, w.steel, mosiadz)


Q_OKA = .60                                          # skala zasobnika na odkrytym torze: Ø 115 m


def zasobnik(x, y, z, q=Q_OKA, n=20):
    """Zasobnik energii: płaska kopuła w kamiennym pierścieniu, osadzona w żebrze oporowym jak oczko w pierścionku. Mniejszy i jaśniejszy
    niż w koncepcji: szeroka, ciemna kopuła nad czernią zostawiała w pędzie ciemne prostokąty i zamykała prześwit."""
    pr = [(0, -132), (34, -126), (84, -44), (96, -30), (96, 0), (84, 0), (80, -6), (72, -6), (66, 6), (48, 22), (26, 31), (20, 31), (20, 26)]
    k = [trawertyn, trawertyn, kosc, marmur, marmur, mosiadz, w.graphite, w.titan, w.titan, w.titan, mosiadz, mosiadz]
    for (r0, z0), (r1, z1), m in zip(pr, pr[1:], k):
        for j in range(n):
            a, b = 2 * pi * j / n, 2 * pi * (j + 1) / n; mm = m if m != w.titan or j % 2 else kosc; P = lambda r, t, h: (x + r * q * cos(t), y + r * q * sin(t), z + h * q)
            if r0 < 1: wielokat((P(0, 0, z0), P(r1, b, z1), P(r1, a, z1)), mm)
            else: czworokat(P(r0, a, z0), P(r0, b, z0), P(r1, b, z1), P(r1, a, z1), mm)
    wielokat([(x + 20 * q * cos(2 * pi * j / n), y + 20 * q * sin(2 * pi * j / n), z + 26 * q) for j in range(n)], lapis)


Z_OKA = (775.0, -613.0)                              # (y, z) wierzchu pierścienia zasobnika między klingą i belką


def zebra_oporowe():
    """Dwa kamienne żebra na przęsło: od obucha klingi głównej do belki, dalej pod pasem zewnętrznym do cokołu galerii."""
    for x in X_ZEBER:
        g = [(500, -694), (560, -668), (640, -648), (775, -630), (910, -606), (990, -580), (1052, -540)]; d = [(476, -800), (560, -764), (640, -738), (775, -712), (910, -692), (990, -676), (1052, -640)]
        plat(x - 14, x + 14, g, d, kosc, trawertyn, w.titan)
        for s in (-1, 1): plat(*sorted((x + s * 13, x + s * 19)), [(y, z + 5) for y, z in g], [(y, z - 13) for y, z in g], kosc, mosiadz)
        plat(x - 22, x + 22, [(478, -704), (536, -676)], [(478, -806), (536, -776)], mosiadz)                # opaska na obuchu
        zasobnik(x, *Z_OKA)
        # pod pasem zewnętrznym: stalowa listwa w tej samej osi, dotyka klingi w dwóch kotwach i kończy się w cokole galerii
        g = [(1196, -560), (1330, -486), (1470, -420), brzuch(1600, 9, 'zewnetrzna'), brzuch(1680, 9, 'zewnetrzna'), brzuch(1780, 7, 'zewnetrzna'), brzuch(1890, 7, 'zewnetrzna'), (1960, -404), (2010, -404)]
        d = [(1196, -640), (1330, -566), (1470, -506), (1600, -474), (1680, -478), (1780, -494), (1890, -500), (1960, -506), (2010, -520)]
        plat(x - 13, x + 13, g, d, w.titan, marmur, w.graphite)
        for s in (-1, 1): plat(*sorted((x + s * 12, x + s * 18)), [(y, z + 12) for y, z in d], d, w.steel)
        for y0, y1 in ((1572, 1700), (1836, 1944)): plat(x - 24, x + 24, [brzuch(y0, 3, 'zewnetrzna'), brzuch(y1, 3, 'zewnetrzna')], [(y0, brzuch(y0, 3, 'zewnetrzna')[1] - 30), (y1, brzuch(y1, 3, 'zewnetrzna')[1] - 30)], mosiadz)


def zebra_planety():
    """Strona planety: pas jachtów wisi na dwóch smukłych stalowych żebrach i na końcu łęku nośnego. Żebra są ciemne, cienkie i rzadkie,
    a na jednym z nich leży kładka z poręczami."""
    b = bezier((-1564, -352), (-1330, -520), (-820, -712), (-18, -707), 16)[::-1]
    for x in X_ZEBER:
        for d in (-9, 9): przemiec(tor_yz(b, x + d), [(1, -3.2), (1, 3.2), (-1, 3.2), (-1, -3.2)], [marmur2, w.graphite, w.graphite, w.graphite], skala=lambda t: (22 - 12 * t, 1), czapki=True)
        for q in b[1:-1:2]: pudlo(x - 8, x + 8, q[0] - 4, q[0] + 4, q[1] - 4, q[1] + 4, w.titan)
        plat(x - 18, x + 18, [brzuch(-150, 5), brzuch(-30, 5)], [(-150, -712), (-30, -738)], mosiadz); plat(x - 16, x + 16, [(-1600, -350), (-1520, -350)], [(-1600, -372), (-1520, -384)], mosiadz)
        if x < 0: continue
        zk = lambda y: -372 + (y + 1430) * (-608 + 372) / (1430 - 452)       # kładka schodzi od pasa jachtów do krawędzi klingi głównej
        ys = [-1436 + i * (1436 - 450) / 8 for i in range(9)]
        plat(x - 6, x + 6, [(y, zk(y)) for y in ys], [(y, zk(y) - 4) for y in ys], w.titan)
        for d in (-5, 5): w.beam((x + d, ys[0], zk(ys[0]) + 9), (x + d, ys[-1], zk(ys[-1]) + 9), 1.6, mosiadz, n=3)
        for i in range(17): y = ys[0] + (i + .5) * (ys[-1] - ys[0]) / 17; pudlo(x - 5.6, x - 4.4, y - .6, y + .6, zk(y), zk(y) + 9, w.steel, dol=False)
        for y in ys[1:-1]:
            g = min(b, key=lambda q: abs(q[0] - y)); w.beam((x, y, zk(y) - 3), (x, y, g[1] + 12), 3, w.titan, n=5)


# ── Łęk nośny w osi styku ──
LEK_N = bezier((2620, -1920), (2380, -1180), (1000, -985), (-1572, -350), 30)


def _z_leku(y):
    for (a, b), (c, d) in zip(LEK_N, LEK_N[1:]):
        if c <= y <= a: return b + (d - b) * (a - y) / (a - c)


def lek_nosny():
    """Od stopy arkady pod całym torem do pasa przy planecie; zwęża się i lżeje w stronę planety. Klinga główna leży w siodle,
    pas zewnętrzny i filar stoją na słupach."""
    for s in (-1, 1):
        with lustro_x(s):
            with przesun(STYK): przemiec(tor_yz(LEK_N), [(1, 0), (1, -50), (.7, -66), (-.7, -66), (-1, -50), (-1, 0)], lambda i, j: (marmur, marmur if j % 2 else kosc, w.titan, kosc if j < 20 else w.titan, trawertyn)[i] if j < 21 else (marmur2, trawertyn, w.graphite, w.graphite, w.graphite)[i], zam=False, skala=lambda t: (120 - 103 * t if t < .6 else 58.2 - 42 * min(1, (t - .6) / .2), 1 - .70 * t))
            ys = [-150, -70, 20, 110, 200, 290, 370, 440, 488]
            plat(STYK - 132, STYK, [brzuch(y, 7) for y in ys], [(y, _z_leku(y) - 24) for y in ys], marmur, kosc, trawertyn, konce=True)      # siodło klingi głównej
            plat(STYK - 140, STYK, [brzuch(y, 2) for y in ys], [(y, brzuch(y, 2)[1] - 13) for y in ys], mosiadz)
            for d in (40, 88): plat(STYK - 133.5, STYK - 130, [(y, _z_leku(y) + 6 + (brzuch(y)[1] - _z_leku(y)) * .5 + 5) for y in ys[1:-1]], [(y, _z_leku(y) + 6 + (brzuch(y)[1] - _z_leku(y)) * .5 - 5) for y in ys[1:-1]], w.graphite, konce=False) if d == 40 else None
            polblok(138, 1003, 1249, -560, -500, marmur, 30); polblok(112, 1030, 1222, -660, -560, kosc, 30, 138, 1003, 1249, gora=False); polblok(120, 1022, 1230, -676, -660, mosiadz, 26, dol=True)
            polblok(96, 1046, 1206, _z_leku(1126) - 30, -676, marmur, 26, gora=False, dol=True)
            for y0, y1 in ((1080, 1172),): pudlo(STYK - 99, STYK - 95, y0, y1, _z_leku(1126) + 40, -700, w.glazing)
            for y, pas in ((1640, 'zewnetrzna'), (1880, 'zewnetrzna')):      # słupy pasa zewnętrznego z głowicami
                z1 = brzuch(y, 8, pas)[1]; zd = _z_leku(y) - 24; polblok(46, y - 34, y + 34, zd, z1 - 74, marmur, 12, dol=True); polblok(52, y - 40, y + 40, z1 - 80, z1 - 70, mosiadz, 12, dol=True); polblok(52, y - 44, y + 44, z1 - 70, z1 - 34, kosc, 14, 66, y - 62, y + 62, gora=False)
                plat(STYK - 66, STYK, [brzuch(y - 62, 6, pas), brzuch(y, 6, pas), brzuch(y + 62, 6, pas)], [(y - 62, z1 - 36), (y, z1 - 36), (y + 62, z1 - 36)], kosc)
            for y in (2060, 2170, 2280, 2390): w.beam((STYK - 26, y, _z_leku(y) - 20), (STYK - 26, y, -690), 30, kosc, n=6)
            wyciag([(-1610, -352), (-1610, -374), (-1580, -392), (-1520, -400), (-1500, -396), (-1500, -356)][::-1], STYK - 42, STYK, mosiadz, czapki=True)      # opaska pasa jachtów


# ── Filary i łęki przyporowe w osi styku przęseł ──
LEK_G = bezier((1117, 150), (1121, 545), (1650, 735), (2660, 735), 24)       # górny łęk: oś
LEK_D = bezier((1182, 250), (1202, 464), (1720, 508), (2660, 508), 20)


def _przekroj_leku(h):                               # połówka: v = 0 w płaszczyźnie styku, −h na licu; dwie kamienne krawędzie i ciemna wnęka
    return [(1, 0), (1, -h * .66), (.86, -h), (.52, -h), (.47, -h * .90), (.42, -h * .62), (-.42, -h * .62), (-.47, -h * .90), (-.52, -h), (-.86, -h), (-1, -h * .66), (-1, 0)]


def filar_i_leki(kap=0.0, cokol=-500.0, sterczyny=True, wnetrze=False):
    """`kap` — o ile niżej stoi kapitel (w nawie robi miejsce na ekran nad arkadą); `wnetrze` — bez części, które chowa sklepienie."""
    kk = [marmur, marmur, marmur, w.graphite, w.graphite, w.titan, w.graphite, w.graphite, marmur, marmur, kosc]
    k = lambda i, j: kk[i] if kk[i] != marmur or j % 2 == 0 else marmur2
    g0 = 112 + kap                                                           # spód kapitela
    for s in (-1, 1):
        with lustro_x(s):
            polblok(138, 1003, 1249, cokol, -360, kosc, 30); polblok(130, 1005.5, 1246, -360, -346, w.graphite, 30); polblok(138, 1003, 1249, -346, -300, marmur, 30, 104, 1024, 1228, dol=True)
            # trzon: dwa kamienne skrzydła i ciemny szyb z windą i przewodem między nimi
            for y0, y1 in ((1032, 1094), (1156, 1218)): polblok(82, y0, y1, -300, g0, marmur, 16)
            polblok(60, 1094, 1156, -300, g0, w.graphite, 0)
            pudlo(STYK - 62, STYK - 59, 1112, 1138, -290, g0 - 8, w.glazing)
            for z in range(-280, int(g0) - 12, 47): pudlo(STYK - 70, STYK - 58, 1094, 1156, z, z + 6, kosc)
            for y, u in ((1032, -1), (1218, 1)):                             # okna na licach od pasa głównego i od pasa zewnętrznego
                pudlo(STYK - 44, STYK, *sorted((y, y + u * 4)), -286, g0 - 14, w.glazing, konce='od')
                for z in range(-286, int(g0) - 14, 48): pudlo(STYK - 46, STYK, *sorted((y, y + u * 6)), z, z + 5, kosc, konce='od')
            polblok(88, 1026, 1224, g0, g0 + 12, mosiadz, 20, dol=True); polblok(88, 1026, 1224, g0 + 12, g0 + 60, marmur, 24, 108, 1007, 1244); polblok(108, 1007, 1244, g0 + 60, g0 + 80, kosc, 30)
            with przesun(STYK): przemiec(tor_yz(LEK_G), _przekroj_leku(70), k, zam=False, czapki=True, skala=lambda t: (98 - 42 * min(1, t * 1.5), 1))
            with przesun(STYK): przemiec(tor_yz(LEK_D), _przekroj_leku(44), k, zam=False, skala=lambda t: (33, 1))
            for d in (-34, -6) if not wnetrze else ():                       # schody serwisowe na grzbiecie łęku
                t = [(STYK + d, o[1] + e[1] * (98 - 42 * min(1, i / 24 * 1.5) + 9), o[2] + e[2] * (98 - 42 * min(1, i / 24 * 1.5) + 9)) for i, (o, e, _) in enumerate(tor_yz(LEK_G))][5:]
                for a, b in zip(t[::2], t[2::2]): w.beam(a, b, 1.8, mosiadz, n=3); w.beam(a, (a[0], a[1], a[2] - 9), 1.8, w.steel, n=3)
            for u in (-.22, 0, .22):                                         # cięgna we wnęce górnego łęku
                przemiec([((STYK - 50, o[1] + e[1] * u * 70, o[2] + e[2] * u * 70), e, f) for o, e, f in tor_yz(LEK_G)], [(-4, 0), (0, -5), (4, 0)], w.steel if u else w.champagne, zam=False)
            for j in range(4, 19, 2):                                        # kolumienki między łękami
                y, z = LEK_D[j]; g = min(LEK_G, key=lambda q: abs(q[0] - y)); dz = 98 - 42 * min(1, LEK_G.index(g) / 24 * 1.5)
                w.beam((STYK - 20, y, z + 28), (STYK - 20, y, g[1] - dz * .9), 13, marmur, n=6); pudlo(STYK - 32, STYK - 8, y - 11, y + 11, z + 28, z + 40, kosc)
            if not sterczyny: continue
            # głowica na ramieniu filara: obciążnik i sterczyna ze światłem pozycyjnym
            polblok(52, 1034, 1142, 192, 330, marmur, 18); polblok(60, 1026, 1150, 330, 344, mosiadz, 18, dol=True); polblok(52, 1036, 1140, 344, 402, kosc, 18, 30, 1058, 1118)
            pudlo(STYK - 55, STYK - 51, 1062, 1114, 214, 318, w.glazing); pudlo(STYK - 26, STYK, 1030, 1035, 214, 318, w.glazing, konce='od')
            sterczyna(1088, 402, 150, 17)


# ── Wielka arkada i obręcz ──
ZL, RX, RZ, GA = 40.0, 781.0, 690.0, 84.0            # nasada, półosie w świetle i grubość pierścienia wielkiego łuku
ZB = ZL + RZ + GA                                    # spód belkowania
ZT = ZB + 130                                        # wierzch obręczy
EKRAN_ARKADY = dict(x=842.0, dol=(Y0 - 7, ZB + 25), gora=(Y0 - 20, ZB + 103))      # lico ekranu na fryzie: 1684 × 79 m, pochylone ku torowi


def archiwolta(tor, y0, y1, gr, wyst=12):
    a, b = y0 - wyst, y1 + wyst; g = gr
    pr = [(0, y0 + 6), (0, y1 - 6), (.12 * g, y1 + 4), (.50 * g, y1 + 4), (.60 * g, y1 - 6), (.70 * g, b), (g, b), (g, a), (.70 * g, a), (.60 * g, y0 + 6), (.50 * g, y0 - 4), (.12 * g, y0 - 4)]
    def k(i, j):
        if i in (3, 4, 8, 9): return w.graphite
        if i == 6: return trawertyn
        if i in (5, 7): return marmur
        return marmur if j % 2 else kosc
    przemiec(tor, pr, k, czapki=True)


def _kregi_pachwiny(n=3, xp=838.0):
    """Kręgi styczne do łuku, do belki i do siebie nawzajem: odciążają pachwinę zamiast pełnej ściany."""
    el = [((RX + GA) * cos(a), ZL + (RZ + GA) * sin(a)) for a in (i * pi / 720 for i in range(361))]
    wyn = []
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
    t = tor_xz(x, z, r, r, 2 * pi, 0, n); przemiec(t, [(0, y0), (-.55 * g, y0 - 6), (-g, y0 + 14), (-g, y1 - 14), (-.55 * g, y1 + 6), (0, y1)], [*m, w.titan])


def arkada_gorna(lukiem=True):
    if lukiem:
        tor = tor_xz(0, ZL, RX, RZ, pi, 0, 41); archiwolta(tor, Y0, Y1, GA)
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
            polblok(94, 2708, 2752, 54, ZB - 60, marmur, 12); polblok(100, 2702, 2758, ZB - 60, ZB - 44, mosiadz, 12, dol=True)
            for z in range(100, 780, 67): pudlo(STYK - 93, STYK - 86, 2662, 2798, z, z + 9, marmur)
            for y0, y1 in ((2576, 2670), (2790, 2892)): polblok(116, y0, y1, ZB - 26, ZB - 6, marmur, 22, dol=True)
            for y0, y1, u in ((2578, 2584, -1), (2884, 2890, 1)):
                pudlo(STYK - 40, STYK, y0, y1, 100, ZB - 40, w.glazing, konce='od')
                for z in range(100, 800, 67): pudlo(STYK - 44, STYK, y0 - (3 if u < 0 else 0), y1 + (3 if u > 0 else 0), z, z + 6, kosc, konce='od')
            # pylon między ekranami: kamienny blok w osi filara, na nim tarcza z godłem i ciepła szczelina okien
            polblok(100, Y0 - 44, Y0 + 20, ZB - 4, ZT + 6, marmur, 16); polblok(108, Y0 - 52, Y0 + 28, ZT + 6, ZT + 18, kosc, 18, dol=True); polblok(108, Y0 - 50, Y0 + 20, ZB + 8, ZB + 16, mosiadz, 18, dol=True)
            pudlo(STYK - 34, STYK, Y0 - 47, Y0 - 44, ZB + 26, ZT - 10, w.glazing, konce='od')
            for z in range(int(ZB) + 26, int(ZT) - 8, 31): pudlo(STYK - 38, STYK, Y0 - 50, Y0 - 44, z - 2, z + 2, kosc, konce='od')
    if lukiem: obrecz()


def zwornik():
    """Rzeźbiony zwornik: stopniowany klin z tarczą, na niej gwiazda Terra Novy; po bokach woluty schodzące na archiwoltę."""
    zc = ZL + RZ + 46
    for y, u in ((Y0 - 12, -1), (Y1 + 12, 1)):
        with ramka(lambda x, yy, z, y=y, u=u: (x, y + u * z, yy), u > 0):
            for a, b, z0, z1, g, m in ((50, 74, ZL + RZ - 16, ZB + 14, 24, marmur), (38, 56, ZL + RZ + 2, ZB + 8, 34, kosc)):
                w.emit([(-a, z0, 0), (a, z0, 0), (b, z1, 0), (-b, z1, 0), (-a, z0, g), (a, z0, g), (b, z1, g), (-b, z1, g)], [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7), (2, 3, 7, 6), (3, 2, 1, 0)], m)
            pierscien(0, zc + 2, 36, 27, 34, mosiadz, 24); pierscien(0, zc + 2, 35, 0, 27, lapis, 24)
            for i in range(8):
                a = i * pi / 4 + pi / 2; r = 25 if i % 2 == 0 else 15; q = .36
                w.emit([(0, zc + 2, 44), (7 * cos(a - q), zc + 2 + 7 * sin(a - q), 37), (r * cos(a), zc + 2 + r * sin(a), 37), (7 * cos(a + q), zc + 2 + 7 * sin(a + q), 37)], [(0, 1, 2), (0, 2, 3)], w.brass)
            for s in (-1, 1):                                                # woluty: zwinięty koniec i ramię po łuku
                t = [((s * (78 + 74 * q), ZL + RZ + 72 - 24 * q ** 2, 12), (0, 1, 0), (0, 0, 1)) for q in (0, .25, .5, .75, 1)]
                przemiec(t, [(-13, -12), (-13, 8), (-4, 15), (8, 15), (13, 8), (13, -12)], [kosc, marmur, marmur, marmur, kosc], zam=False, czapki=True, skala=lambda q: (1.15 - .7 * q, 1 - .3 * q))
                x, z = s * 84, ZL + RZ + 80
                pierscien(x, z, 19, 0, 7, mosiadz, 10); pierscien(x, z, 17, 7, 17, marmur, 16)


def obrecz(x0=-STYK, x1=STYK):
    """Belkowanie. Od toru fryz z wnęką na długi ekran, od kosmosu cięgna obręczy w bocznej wnęce, a w korycie, gdzie rzymski
    akwedukt miał wodę, płynie prąd całego ringu."""
    cale = x1 - x0 > 1000
    p = [(0, 0), (12, 0), (12, 12), (19, 14), (19, 21), (5, 22), (5, 25), (18, 103), (18, 106), (33, 107), (33, 112), (42, 118), (42, 126), (30, 130), (-6, 130), (-30, 122)]
    k = [kosc, marmur, marmur, marmur, mosiadz, zar0 if cale else mosiadz, podkladka if cale else w.graphite, zar2 if cale else mosiadz, mosiadz, kosc, marmur, marmur, marmur, marmur, kosc]
    wyciag([(Y0 - a, ZB + b) for a, b in p], x0, x1, k)
    p = [(0, 0), (12, 0), (12, 16), (18, 18), (18, 26), (-4, 30), (-4, 86), (20, 92), (20, 102), (34, 110), (34, 122), (24, 130), (-6, 130), (-30, 122)]
    k = [kosc, marmur, marmur, marmur, w.graphite, w.graphite, w.graphite, kosc, marmur, marmur, marmur, marmur, kosc]
    wyciag([(Y1 + a, ZB + b) for a, b in p][::-1], x0, x1, k[::-1])
    if not cale:                                                             # skrzydło zaczyna się w powietrzu: czoła obu połówek
        for u, q in ((-1, [(Y0 - a, ZB + b) for a, b in ((0, 0), (18, 14), (18, 104), (33, 110), (42, 120), (42, 126), (30, 130), (-28, 122))]), (1, [(Y1 + a, ZB + b) for a, b in ((0, 0), (18, 16), (18, 98), (34, 112), (34, 122), (24, 130), (-28, 122))])): wielokat([(x0, *p) for p in (q if u < 0 else q[::-1])], kosc)
    for i, z in enumerate((40, 52, 64, 76)): rura([(x0, Y1 + 7, ZB + z), (x1, Y1 + 7, ZB + z)], 5, w.steel if i % 2 else w.champagne, 6)
    pudlo(x0, x1, Y1 + 2, Y1 + 9, ZB - 5, ZB, zar2, konce=False); n = max(1, round((x1 - x0) / 118.25))
    for i in range(n): x = x0 + (i + .5) * (x1 - x0) / n; pudlo(x - 10, x + 10, Y1 - 4, Y1 + 17, ZB + 28, ZB + 92, marmur if i % 2 else mosiadz, dol=False)
    for y in (Y0 - 34, Y1 + 24): balustrada(x0, x1, y, ZT, 9, 23.65, w.steel, mosiadz)
    if not cale:                                                             # krótkie skrzydło przy rozecie: zamiast ekranu okna między pilastrami
        for s in (-1, 1) if x0 < 0 < x1 else (1,): pudlo(x0 + 8, STYK - 106, Y0 - 20, Y0 - 6, ZB + 26, ZB + 102, w.glazing)
    ym = (Y0 + Y1) / 2; plyta(x0, x1, Y0 + 28, Y1 - 28, ZT - 8, lupek); strop(x0, x1, Y0, Y1, ZB, w.titan)      # spód belkowania widać od dołu przez łuk i kręgi pachwin
    for s in (-1, 1):                                                        # dwie skorupy nad korytem: między nimi świeci szczelina
        q = [(ym + s * a, ZT + b) for a, b in ((50, -8), (50, 8), (44, 22), (30, 34), (15, 38), (12, 34), (12, 4))]; k = [kosc, marmur, marmur, marmur, mosiadz, w.graphite]
        if s > 0: q, k = q[::-1], k[::-1]
        wyciag(q, x0, x1, k)
    if cale:
        for d in (-1, 1): spoiny((ym + d * 50.6, ZT - 6), (ym + d * 50.6, ZT + 8), AR, lupek, .9); spoiny((ym + d * 50.4, ZT + 8.4), (ym + d * 44.4, ZT + 22.6), AR, lupek, .9); spoiny((ym + d * 44.2, ZT + 22.6), (ym + d * 30, ZT + 34.6), AR, lupek, .9); spoiny((ym + d * 30, ZT + 34.6), (ym + d * 15, ZT + 38.6), AR, lupek, .9)
    plyta(x0, x1, ym - 12, ym + 12, ZT + 16, prad)
    n = max(1, round((x1 - x0) / 236.5))
    if cale:                                                                 # drobiazg na koronie: lampy, włazy, skrzynki i wózki obsługi na obu ciągach
        for y, u in ((Y0 - 8, -1), (Y1 + 6, 1)):
            lampy(y + u * 10, ZT, 118.25, 7, zar2)
            for i in range(16):
                x = -STYK + (i + .5) * 118.25 + 31; plyta(x - 9, x + 9, y - 7, y + 7, ZT + .5, mosiadz if i % 4 == 0 else w.graphite); plyta(x - 7, x + 7, y - 5, y + 5, ZT + .9, w.vent)
                if i % 2: pudlo(x - 46, x - 34, y - 5, y + 5, ZT, ZT + 6, w.titan, dol=False)
            for i in range(2): x = -430 + i * 760 + u * 90; w.block(x, y, ZT + 1, 28, 9, 9, marmur, 2.5, 2); pudlo(x - 11, x + 8, y - 4.8, y + 4.8, ZT + 5, ZT + 8, kabina)
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n
        przemiec(tor_yz([(ym - a, ZT + b) for a, b in ((52, -6), (52, 10), (45, 25), (30, 38), (0, 42), (-30, 38), (-45, 25), (-52, 10), (-52, -6))], x), [(-2, -6), (3, -4), (3, 4), (-2, 6)], [marmur, braz, marmur], zam=False)


def arkada_dolna():
    """Dolne piętro akweduktu: niesie tor od spodu, stopy spina dolna obręcz."""
    zs, rx, rz, y0, y1 = -1540.0, 736.0, 850.0, 2636.0, 2832.0
    tor = tor_xz(0, zs, rx, rz, pi, 0, 31); archiwolta(tor, y0, y1, 104, 14)
    z = [((o[0] + e[0] * 100, 0, o[2] + e[2] * 100), e, f) for o, e, f in tor]; z = [((-STYK, 0, zs), None, None)] + [q for q in z if abs(q[0][0]) < STYK] + [((STYK, 0, zs), None, None)]
    sciana_nad_lukiem(z, -596, y0, trawertyn, -1); sciana_nad_lukiem(z, -596, y1, kosc, 1)
    przemiec([((o[0] - e[0] * 2, y1 - 26, o[2] - e[2] * 2), e, f) for o, e, f in tor], [(0, 0), (0, 13)], zar2, zam=False)
    for s in (-1, 1):
        with lustro_x(s):
            polblok(250, 2560, 2898, -2060, -1960, kosc, 40); polblok(240, 2570, 2890, -1960, -1944, w.graphite, 40); polblok(244, 2570, 2896, -1944, -1600, marmur, 40, 214, 2592, 2880)
            polblok(206, 2598, 2872, -1600, -1586, mosiadz, 30); polblok(212, 2594, 2880, -1586, -1540, marmur, 30, 230, 2580, 2894)
            for a, b in ((-1540, -1000), (-988, -596)): polblok(116, 2820, 2888, a, b, marmur, 18, 106, None, 2880)
            pudlo(STYK - 40, STYK, 2882, 2892, -1500, -620, w.glazing, konce='od')
            for q in range(-1490, -620, 67): pudlo(STYK - 44, STYK, 2882, 2895, q, q + 7, kosc, konce='od')
            polblok(200, 2600, 2860, -2230, -2060, kosc, 40, 250, 2560, 2898, gora=False, dol=True); polblok(40, 2700, 2760, -2380, -2230, w.titan, 12, 200, 2600, 2860, dol=True)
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


# ── Galeria obsługi i szklany pasaż ──
GZ = 84.0                                            # galeria stoi wyżej niż w koncepcji: jej arkady mają być widać nad grzbietem szyny oporowej
YP, RP, HP, ZP = 2330.0, 128.0, 104.0, 184.0 + GZ    # pasaż: oś, półszerokość, strzałka i nasada sklepienia


def galeria():
    G = lambda pkt: [(y, z + GZ) for y, z in pkt]
    wyciag([(2500, -700), (2060, -700), (1996, -610), (1996, -253 + GZ), (1988, -252 + GZ), (1988, -248 + GZ), (1996, -250 + GZ), (2056, -250 + GZ)], -STYK, STYK, [w.titan, trawertyn, trawertyn, marmur, marmur, marmur, lupek])      # gzyms wystaje 8 m, posadzka idzie aż do ściany z oknami
    for i in range(8):                                                       # łożyska oporowe: o nie opiera się szyna oporowa pasa zewnętrznego
        x = -STYK + (i + .5) * 236.5; pudlo(x - 30, x + 30, 1962, 2000, -344, -276, kosc); pudlo(x - 34, x + 34, 1980, 1998, -352, -268, mosiadz)
    pudlo(-STYK, STYK, 1990, 1996, -372, -366, zar2, konce=False); czworokat((-STYK, 2470, -540), (STYK, 2470, -540), (STYK, 2502, -560), (-STYK, 2502, -560), trawertyn)      # odsadzka między ścianą tylną i pasem pośrednim
    arkada(-STYK, 32, AR, 2002, 30, -250 + GZ, -178 + GZ, -112 + GZ, 41, marmur, kabina3, seg=8, prog=.42)
    wyciag(G([(2056, -250), (2056, -186)]), -STYK, STYK, w.glazing); wyciag(G([(2056, -186), (2052, -182), (2052, -176), (2056, -172), (2056, -116)]), -STYK, STYK, [marmur, marmur, marmur, kabina2]); plyta(-STYK, STYK, 2033, 2056, -140 + GZ, zar); plyta(-STYK, STYK, 2004, 2032, -124 + GZ, zar)
    gzyms(-STYK, STYK, 2002, -112 + GZ, 20, 34, -1, marmur, kosc, w.graphite)
    zabki(-STYK, STYK, 1995.5, 2001.8, -103 + GZ, -97 + GZ, 14.78, kosc)
    plyta(-STYK, STYK, 1984, 2073, -78 + GZ, lupek); balustrada(-STYK, STYK, 1987, -78 + GZ, 10, 11.825, w.steel, mosiadz)
    # druga kondygnacja, cofnięta: wysokie arkady z oknami w głębi
    arkada(-STYK, 32, AR, 2056, 16, -78 + GZ, 18 + GZ, 74 + GZ, 43, kosc, marmur, seg=6, rz=24); wyciag(G([(2073, -78), (2073, 74)]), -STYK, STYK, w.glazing)
    for z in (-42, -4): pudlo(-STYK, STYK, 2068, 2073, z - 2 + GZ, z + 2 + GZ, marmur, konce=False)
    for i in range(1, 16): x = -STYK + i * 118.25; pudlo(x - 7, x + 7, 2046, 2058, -78 + GZ, 74 + GZ, marmur, dol=False)
    spoiny((2055.6, 30 + GZ), (2055.6, 74 + GZ), AR, w.graphite, 1.0, faza=0.0)
    gzyms(-STYK, STYK, 2060, 72 + GZ, 30, 30, -1, marmur, kosc, w.graphite)
    zabki(-STYK, STYK, 2050, 2058, 82 + GZ, 89 + GZ, 14.78, kosc)
    pudlo(-STYK, STYK, 2032, 2037, 96 + GZ, 101 + GZ, zar2, konce=False)
    # dach: promenada i wąski ogród
    wyciag(G([(2034, 102), (2088, 102), (2092, 107), (2150, 107), (2154, 102), (2198, 102)]), -STYK, STYK, [lupek, kosc, zielen, kosc, lupek]); balustrada(-STYK, STYK, 2040, 102 + GZ, 9, 23.65, w.steel, mosiadz)
    los = random.Random(3); aleja([(-STYK + (i + .5) * STYK / 21 + los.uniform(-14, 14), 2121 + los.uniform(-19, 19), 107 + GZ, los.uniform(8, 15)) for i in range(42)], los)
    pasaz()
    # ściana tylna, widoczna od kosmosu przez wielkie łuki: trzy pasy okien, stropy i pilastry
    wyciag([(2458, 188 + GZ), (2482, 184 + GZ), (2482, 168 + GZ), (2470, 160 + GZ), (2470, 78 + GZ), (2478, 74 + GZ), (2478, 62 + GZ), (2470, 58 + GZ), (2470, -30 + GZ), (2478, -34 + GZ), (2478, -46 + GZ), (2470, -50 + GZ), (2470, -140 + GZ), (2486, -146 + GZ), (2486, -166 + GZ), (2470, -176 + GZ), (2470, -540)], -STYK, STYK,
           [marmur, marmur, kosc, w.glazing, marmur, marmur, kosc, w.glazing, marmur, marmur, kosc, w.glazing, marmur, marmur, w.graphite, trawertyn])
    for i in range(32): x = -STYK + (i + .5) * AR; pudlo(x - (9 if i % 2 else 5), x + (9 if i % 2 else 5), 2468, 2480, -140 + GZ, 160 + GZ, marmur if i % 2 else kosc, dol=False)
    for i in range(4):                                                       # wagoniki obsługi na belce oporowej i na dachu galerii
        x = -STYK + 190 + i * 473 + 60 * sin(i * 3.1)
        for y, z in ((1134, -272), (2064, 102 + GZ)):
            xx = x + (140 if z > 0 else 0); w.block(xx, y, z + 1.5, 34, 11, 11, marmur, 3, 2); pudlo(xx - 15, xx + 15, y - 6, y + 6, z + 6, z + 9.5, kabina); pudlo(xx + 16, xx + 17.6, y - 4, y + 4, z + 3, z + 5, w.polar)


def pasaz(n=8):
    """Szklany pasaż na dachu galerii: ściana i sklepienie z tafli między kamiennymi żebrami, w środku oświetlona ulica: sklepy na
    dwóch poziomach, ganek, aleja drzew i ciągła linia światła pod kalenicą."""
    zp = 102 + GZ; luk = [(YP - RP * cos(pi * i / n), ZP + HP * sin(pi * i / n)) for i in range(n + 1)]
    wyciag([(2196, zp), (2196, zp + 9), (2204, zp + 12)], -STYK, STYK, [kosc, marmur]); wyciag([(2196, ZP - 14), (2184, ZP - 11), (2184, ZP - 2), (2204, ZP + 2), (2204, ZP - 10), (2196, ZP - 14)], -STYK, STYK, [kosc, marmur, marmur, marmur, kosc])
    for i in range(32):
        a, b = -STYK + i * AR, -STYK + (i + 1) * AR
        szyba([(a, 2199, zp + 10), (b, 2199, zp + 10), (b, 2199, ZP - 13), (a, 2199, ZP - 13)], w.galeria, (0, -1, 0))
        for (ya, za), (yb, zb) in zip(luk, luk[1:]): szyba([(a, ya, za), (b, ya, za), (b, yb, zb), (a, yb, zb)], w.galeria, (0, (ya + yb) / 2 - YP, (za + zb) / 2 - ZP + 1))
    for i in range(33):                                                      # żebra: co czwarte mocne, kamienne; na styku po połowie
        x = -STYK + i * AR; h = 7.0 if i % 4 == 0 else 2.4; a, b = max(-STYK, x - h), min(STYK, x + h)
        przemiec(tor_yz(luk, x), [(-3, a - x), (5 if h > 3 else 3, a - x), (5 if h > 3 else 3, b - x), (-3, b - x)], marmur if h > 3 else kosc); pudlo(a, b, 2193 if h > 3 else 2196, 2202, zp + 4, ZP, marmur if h > 3 else kosc, dol=False, konce=True)
    pudlo(-STYK, STYK, YP - 7, YP + 7, ZP + HP - 3, ZP + HP + 7, marmur, konce=False)
    for q in (2, 6): y, z = luk[q]; pudlo(-STYK, STYK, y - 2.4, y + 2.4, z - 2.4, z + 2.8, mosiadz, konce=False)
    # wnętrze: ulica, sklepy pod arkadami, na piętrze ganek i okna, środkiem aleja drzew
    plyta(-STYK, STYK, 2202, 2458, zp + 1, w.slab); plyta(-STYK, STYK, 2274, 2356, zp + 2.4, zielen); plyta(-STYK, STYK, 2311, 2319, zp + 2.8, kosc)
    for y in (2274, 2356): pudlo(-STYK, STYK, y - 2, y + 2, zp + 1, zp + 4, kosc, konce=False)
    arkada(-STYK, 32, AR, 2440, 14, zp + 1, zp + 28, zp + 49, 38, marmur, kabina3, seg=5, prog=.4); wyciag([(2454, zp + 1), (2454, zp + 20), (2454, zp + 46)], -STYK, STYK, [kabina2, kabina])
    for i in range(32): x = -STYK + (i + .5) * AR; pudlo(x - 15, x + 15, 2433, 2440, zp + 27, zp + 30, mosiadz if i % 3 else w.titan)      # markizy
    wyciag([(2408, zp + 50), (2408, zp + 56), (2456, zp + 56)], -STYK, STYK, [marmur, w.slab]); strop(-STYK, STYK, 2408, 2440, zp + 50, kosc); pudlo(-STYK, STYK, 2414, 2420, zp + 46, zp + 49, zar0, konce=False); wyciag([(2456, zp + 56), (2456, zp + 104), (2458, zp + 104), (2458, zp + 56)], -STYK, STYK, [w.glazing, kosc, kosc])      # druga strona: widać ją przez szkło od kosmosu
    balustrada(-STYK, STYK, 2411, zp + 56, 7, 23.65, w.steel, mosiadz); pudlo(-STYK, STYK, YP - 4, YP + 4, ZP + HP - 9, ZP + HP - 5, zar0, konce=False); pudlo(-STYK, STYK, 2212, 2216, zp + 1, zp + 4, zar2, konce=False)
    for i in range(16): x = -STYK + (i + .5) * 118.25; pudlo(x - 5, x + 5, 2448, 2458, zp + 56, zp + 104, marmur, dol=False)
    los = random.Random(7)
    aleja([(-STYK + (i + .5) * STYK / 20 + los.uniform(-9, 9), y + los.uniform(-7, 7), zp + 2, los.uniform(9, 15)) for i in range(40) for y in ((2293, 2337)[i % 2],)], los)


def aleja(drzewa, los):
    """Drzewa z miękkich brył: pień i dwie lub trzy kule korony o różnym odcieniu. (x, y, z, promień korony)."""
    odc = (zielen3, zielen, zielen2); R.z_warsztatu(34); q = np.array(drzewa, float).T; ZI.drzewa(*q[:3], q[3] * 1.25, q[3] * 2.8, 'aleja', podszyt=.9); ZI.drzewa(q[0] + 11, q[1] - 9, q[2], q[3] * .8, q[3] * 1.9, 'taras', podszyt=1)
    with ZI.bryly():
        for x, y, z, r in drzewa: w.beam((x, y, z), (x, y, z + r * 1.2), r * .2, braz, n=4)
        R.z_warsztatu(34)
        for x, y, z, r in drzewa:
            for k in range(2):
                a = los.uniform(0, 2 * pi); q = r * (1 - .28 * k); d = r * .42 * k; kula(x + d * cos(a), y + d * sin(a), z + r * (1.55 + .55 * k), q, q * .86, odc[los.randrange(3)])
        R.z_warsztatu(88)


def kula(x, y, z, r, rz, m, n=7):
    k = [(cos(2 * pi * i / n), sin(2 * pi * i / n)) for i in range(n)]; v = [(x, y, z - rz)] + [(x + r * c * a, y + r * c * b, z + rz * h) for h, c in ((-.45, .85), (.35, .92)) for a, b in k] + [(x, y, z + rz)]
    w.emit(v, [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)] + [(1 + i, 1 + (i + 1) % n, 1 + n + (i + 1) % n, 1 + n + i) for i in range(n)] + [(1 + n + i, 1 + n + (i + 1) % n, 2 * n + 1) for i in range(n)], m)


# ── Przęsło wyróżnione: rozeta. Pierścień Ø 1400 m, w który wpływa prąd z koryta: zasobnik energii dla kolejnych przęseł ──
CR, RR = 690.0, 690.0                                # środek i promień zewnętrzny pierścienia


def rozeta():
    """W pędzie obraz rozmywa się o 250 m wzdłuż toru, więc zostają tylko linie równoległe do biegu i kształty szersze od smugi:
    dlatego przez środek idą poziome pokłady z oknami, a w piaście siedzi oko średnicy 360 m."""
    pel = lambda r, n=64: tor_xz(0, CR, r, r, 2 * pi, 0, n); ya, yb = 2606.0, 2854.0
    # pierścień: dwa kamienne policzki, między nimi ciemna komora z uzwojeniem i świecącą szczeliną od środka
    for a, b in ((ya, 2682), (2778, yb)):
        przemiec(pel(RR), [(0, a + 8), (-14, a), (-70, a), (-82, a + 14), (-82, b - 8), (-70, b), (0, b)], lambda i, j: (marmur if j % 2 else marmur2) if i < 5 else w.graphite if i == 5 else kosc)
    przemiec(pel(RR - 16), [(0, 2780), (0, 2680)], w.titan, zam=False); przemiec(pel(RR - 52), [(0, 2680), (0, 2780)], w.graphite, zam=False)      # bieg od 2π do 0: pasek ku +Y patrzy do środka koła, ku −Y na zewnątrz
    przemiec(pel(RR - 57), [(0, 2722), (0, 2738)], prad2, zam=False); przemiec(pel(RR - 13), [(0, 2738), (0, 2722)], prad, zam=False)      # prąd biegnie bez przerw: od środka i z wierzchu, w ciemnym rowku między policzkami
    przemiec(pel(RR - 42), [(4, ya - .8), (-4, ya - .8)], zar, zam=False)      # ciepła linia na licu pierścienia, od strony toru
    for i in range(32):                                                      # obejmy uzwojenia
        a = (i + .5) * pi / 16; c, s = cos(a), sin(a)
        for y in (2645, 2815): w.beam((c * (RR - 88), y, CR + s * (RR - 88)), (c * (RR + 10), y, CR + s * (RR + 10)), 34 if i % 4 else 56, kosc if i % 4 else marmur, 88)      # obejmują same policzki, więc rowek z prądem jest ciągły
        if i % 4 == 0:
            for d in (-20, 20): w.beam((c * (RR + 6) - s * d, 2645, CR + s * (RR + 6) + c * d), (c * (RR + 14) - s * d, 2645, CR + s * (RR + 14) + c * d), 5, mosiadz, 91)
    # maswerk: dwanaście kręgów, pierścień wewnętrzny i szprychy cięgien do piasty
    przemiec(pel(330, 48), [(-8, 2700), (-8, 2760), (8, 2760), (8, 2700)], [lupek, kosc, lupek, marmur])
    for i in range(12):
        a = (i + .5) * pi / 6; c, s = cos(a), sin(a); x, z = 468 * c, CR + 468 * s
        t = tor_xz(x, z, 121, 121, 2 * pi, 0, 28); przemiec(t, [(0, 2694), (-9, 2688), (-16, 2700), (-16, 2760), (-9, 2772), (0, 2766)], [marmur, marmur, lupek, marmur, marmur, lupek])      # lica jasne, wnętrze kręgów ciemne: w pędzie środek rozety nie robi się jasną tarczą
        for q in range(4):                                                   # czwórliść: cztery łuki w każdym kręgu
            g = q * pi / 2 + a; xx, zz = x + 60 * cos(g), z + 60 * sin(g); przemiec(tor_xz(xx, zz, 47, 47, g + 1.95, g - 1.95, 8), [(-4, 2712), (-4, 2748), (4, 2748), (4, 2712)], [lupek, trawertyn, lupek, marmur], czapki=True)
        for d in (-.035, .035): b = a + pi / 12 + d; w.beam((334 * cos(b), 2730, CR + 334 * sin(b)), (604 * cos(b), 2730, CR + 604 * sin(b)), 7, w.steel, n=6)
        for d in (-.05, .05): w.beam((176 * cos(a + d), 2730, CR + 176 * sin(a + d)), (322 * cos(a + d * .4), 2730, CR + 322 * sin(a + d * .4)), 5, w.steel, n=5)
    oko()
    # ramiona: łuki od filarów podtrzymują pierścień jak dłonie, pod nim cokół z rozdzielnią
    for s in (-1, 1):
        with lustro_x(s):
            b = bezier((790, 40), (770, 330), (560, 60), (190, 14), 16)
            t = [((x, 0, z), (e[1], 0, e[2]), (0, 1, 0)) for (x, z), (_, e, _) in zip(b, tor_yz(b))]
            przemiec(t, [(-46, 2640), (-60, 2652), (-60, 2808), (-46, 2820), (30, 2820), (30, 2640)], [marmur, kosc, marmur, marmur, trawertyn, marmur])
            obrecz(666, STYK)
    pudlo(-560, 560, 2628, 2832, -184, -40, kosc, dol=False); pudlo(-580, 580, 2616, 2844, -40, -20, marmur); pudlo(-300, 300, 2650, 2810, -20, 26, w.titan, dol=False)
    for x in range(-480, 500, 120): pudlo(x - 40, x + 40, 2622, 2838, -150, -60, w.glazing)
    for z0 in (CR + 338, CR - 338):                                          # galerie w cięciwie pierścienia: poziome linie, które w pędzie zostają ostre
        a = sqrt((RR - 86) ** 2 - 338 ** 2)
        for b0, b1, g, m in ((-9, -5, 17, marmur), (-5, 6, 13, w.glazing), (6, 10, 18, kosc)): pudlo(-a, a, 2790 - g, 2790 + g, z0 + b0, z0 + b1, m)
        pudlo(-a, a, 2769, 2772, z0 + 6, z0 + 10, zar0, konce=False); pudlo(-a, a, 2771, 2774, z0 - 9, z0 - 6, zar2, konce=False)
    # korona na szczycie: niski, długi grzebień wzdłuż toru zamiast masztu, z linią światła pozycyjnego
    for u in (-1, 1): wielokat([(x, 2730 + u * 62, CR + RR + z) for x, z in ((-250, -40), (250, -40), (215, 14), (150, 30), (-150, 30), (-215, 14))][::1 if u < 0 else -1], marmur)
    for (a, b), (c, d) in zip(((-250, -40), (-215, 14), (-150, 30), (150, 30), (215, 14)), ((-215, 14), (-150, 30), (150, 30), (215, 14), (250, -40))): czworokat((a, 2668, CR + RR + b), (c, 2668, CR + RR + d), (c, 2792, CR + RR + d), (a, 2792, CR + RR + b), kosc)
    pudlo(-140, 140, 2716, 2744, CR + RR + 30, CR + RR + 36, mosiadz); pudlo(-136, 136, 2720, 2740, CR + RR + 36, CR + RR + 41, czerwien); g = [(-140, 41), (-128, 50), (-50, 62), (0, 84), (50, 62), (128, 50), (140, 41)]
    for (a, b), (c, d) in zip(g, g[1:]):                                     # boki pasami: grzebień jest wklęsły, a wachlarz z jednego punktu wychodziłby poza jego obrys
        for u in (-1, 1): q = [(x, 2730 + u * 8, CR + RR + z) for x, z in ((a, 41), (c, 41), (c, d), (a, b))]; czworokat(*(q if u < 0 else q[::-1]), marmur)
        czworokat((a, 2722, CR + RR + b), (c, 2722, CR + RR + d), (c, 2738, CR + RR + d), (a, 2738, CR + RR + b), kosc)


def oko():
    """Piasta: oko rozety, okrągła hala rozdzielni z siedmioma pokładami, i most widokowy przez całą średnicę."""
    r, y0, y1 = 170.0, 2672.0, 2788.0; pel = lambda q, n=48: tor_xz(0, CR, q, q, 2 * pi, 0, n)
    przemiec(pel(r), [(6, y0 + 6), (0, y0 - 6), (-16, y0 - 6), (-22, y0 + 8), (-22, y1 - 8), (-16, y1 + 6), (0, y1 + 6), (6, y1 - 6)], [marmur, marmur, mosiadz, w.graphite, mosiadz, marmur, marmur, kosc])
    for y, u in ((y0 + 12, -1), (y1 - 12, 1)):
        with ramka(lambda x, yy, z, y=y, u=u: (x, y + u * z, CR + yy), u > 0):
            pierscien(0, 0, -1.5, 0, 153, w.graphite, 32)                       # tło pokładów: bez niego widać przez szczeliny lico po drugiej stronie
            for i in range(7):                                               # pokłady: rzędy okien między jasnymi stropami, równolegle do biegu
                a, b = -150 + i * 300 / 7, -150 + (i + 1) * 300 / 7; h = lambda q: sqrt(max(0, 152 ** 2 - min(150, abs(q)) ** 2)); m = min(h(a), h(b)); q0, q1 = h(a), h(b)
                w.emit([(-q0, a + 4, 0), (q0, a + 4, 0), (q1, b, 0), (-q1, b, 0)], [(0, 1, 2, 3)], w.glazing); q = max(q0, q1) - 2; w.emit([(-q, a - 3, 5), (q, a - 3, 5), (q, a + 3, 5), (-q, a + 3, 5), (-q, a + 3, 0), (q, a + 3, 0), (-q, a - 3, 0), (q, a - 3, 0)], [(0, 1, 2, 3), (3, 2, 5, 4), (1, 0, 6, 7)], kosc) if i else None
                if i in (2, 5): w.emit([(-q, a + 4, 3), (q, a + 4, 3), (q, a + 7, 3), (-q, a + 7, 3)], [(0, 1, 2, 3)], zar)
            pierscien(0, 0, 7, 40, 58, marmur, 24); pierscien(0, 0, 8, 34, 42, mosiadz, 24); pierscien(0, 0, 6, 0, 36, prad, 20)
    przemiec(pel(r + 6.6), [(0, y0 + 34), (0, y0 + 26)], prad, zam=False); przemiec(pel(r + 6.6), [(0, y1 - 26), (0, y1 - 34)], prad2, zam=False)
    for i in range(24): a = 2 * pi * i / 24; c, s = cos(a), sin(a); w.beam((c * (r - 2), 2730, CR + s * (r - 2)), (c * (r + 11), 2730, CR + s * (r + 11)), 9, w.titan if i % 6 else mosiadz, 84)
    for s in (-1, 1):                                                        # most: dwa pokłady okien, z wierzchu ogród, na krawędziach linie światła
        with lustro_x(s):
            for z0, z1, g, m in ((-17, -13, 34, marmur), (-13, -2, 28, w.glazing), (-2, 2, 34, kosc), (2, 13, 28, w.glazing), (13, 18, 36, marmur)): pudlo(168, 612, 2730 - g, 2730 + g, CR + z0, CR + z1, m)
            for u in (-1, 1): pudlo(170, 610, *sorted((2730 + u * 36, 2730 + u * 39)), CR + 13, CR + 17, zar); pudlo(170, 610, *sorted((2730 + u * 34, 2730 + u * 36.5)), CR - 17, CR - 14, zar2)
            pudlo(176, 604, 2712, 2748, CR + 18, CR + 21, zielen, dol=False)


def belweder():
    """Punkt widokowy nad planetą: owalna kopuła na wsporniku pod krawędzią pasa jachtów."""
    x, y = 0, -1786
    for z, a, h, b, m in ((-416, 40, 44, 96, trawertyn), (-372, 100, 20, 112, marmur), (-352, 112, 6, 112, mosiadz), (-346, 96, 18, 96, w.glazing), (-328, 102, 5, 102, marmur)): w.drum(x, y, z, a, h, m, 28, b, sy=.8)
    w.drum(x, y, -323, 88, .8, w.slab, 20, sy=.8); w.drum(x, y, -322, 34, 3, zielen, 12, sy=.8); w.drum(x, y, -319, 9, 7, zielen2, 7, 13); w.drum(x, y, -312, 13, 5, zielen, 7, 6)
    k = [(cos(2 * pi * i / 16), .8 * sin(2 * pi * i / 16)) for i in range(16)]; war = ((94, -323), (82, -311), (52, -301), (16, -298))
    for (r0, z0), (r1, z1) in zip(war, war[1:]):
        for (a, b), (c, d) in zip(k, k[1:] + k[:1]): szyba([(x + a * r0, y + b * r0, z0), (x + c * r0, y + d * r0, z0), (x + c * r1, y + d * r1, z1), (x + a * r1, y + b * r1, z1)], w.szyba, (a + c, b + d, 1), .2)
    for i in range(0, 16, 2): a, b = k[i]; w.line([(x + a * r, y + b * r, z + .6) for r, z in war], 2.0, mosiadz)
    pierscien(x, y, -297, 0, 17, marmur, 16, .8); plat(-46, 46, [(-1730, -352), (-1650, -348), (-1600, -350)], [(-1730, -404), (-1650, -392), (-1600, -372)], kosc)


# ── Zamknięcie przy kotwicy ──
def przyczolek():
    """Kamienne lico na X = −946: domyka przekroje filara, arkady, galerii i łęków od strony kotwicy, żeby żadna bryła nie kończyła
    się pustą skorupą. Grubość 40 m do wnętrza przęsła, więc kotwica może się o nie oprzeć albo je objąć."""
    x0, x1 = -STYK, -STYK + 40
    def lico(p, m, d=0.0): p = [(x0 + d, *q) for q in p]; wielokat(p, m); wielokat(p[::-1], m)      # z obu stron: przez pasaż i pod łękami widać płytę także od środka przęsła
    def wstega(ramki, u0, u1, m, d=0.0):                                     # pas po łuku od o + e·u0 do o + e·u1
        for (o, e, _), (q, f, _), i in zip(ramki, ramki[1:], range(99)): a, b, c, g = u0(i), u1(i), u1(i + 1), u0(i + 1); lico([(o[1] + e[1] * a, o[2] + e[2] * a), (o[1] + e[1] * b, o[2] + e[2] * b), (q[1] + f[1] * c, q[2] + f[2] * c), (q[1] + f[1] * g, q[2] + f[2] * g)], m, d)
    for y0, y1, z0, z1, m in ((2556, 2900, -2064, -1952, kosc), (2566, 2898, -1952, -1540, marmur), (2580, 2896, -1540, -604, kosc), (2500, 2900, -764, -180, marmur), (2560, 2898, -180, 56, kosc), (2578, 2892, 56, ZB, marmur), (Y0 - 56, Y1 + 46, ZB - 6, ZT + 20, kosc),
                              (1980, 2502, -704, 104 + GZ, marmur), (1002, 1250, -1010, -300, marmur), (1022, 1230, -300, 112, kosc), (1005, 1246, 112, 194, marmur), (1032, 1144, 194, 404, kosc)): pudlo(x0, x1, y0, y1, z0, z1, m)
    for y0, y1, z0, z1 in ((2690, 2770, 110, ZB - 60), (2700, 2760, -1480, -800), (2150, 2350, -380, 60), (1100, 1152, -270, 90), (1096, 1156, -900, -700)):      # okna klatek i wind w licu
        pudlo(x0 - .3, x0 + 2, y0 - 8, y1 + 8, z0 - 8, z1 + 8, mosiadz); pudlo(x0 - .5, x0 + 2, y0, y1, z0, z1, w.glazing)
    luk = [(YP - RP * cos(pi * i / 16), ZP + HP * sin(pi * i / 16)) for i in range(17)]; lico([(2196, 102 + GZ)] + [(2196, ZP)] + luk + [(2464, ZP), (2464, 102 + GZ)], marmur); lico([(YP - .5 * RP, 104 + GZ)] + [(YP - .5 * RP * cos(pi * i / 10), 150 + GZ + .5 * RP * sin(pi * i / 10)) for i in range(11)] + [(YP + .5 * RP, 104 + GZ)], kabina2, -.4)
    g = lambda i: 98 - 42 * min(1, i / 24 * 1.5); wstega(tor_yz(LEK_G), lambda i: -g(i), g, marmur); wstega(tor_yz(LEK_G), lambda i: -g(i) * .45, lambda i: g(i) * .45, w.titan, -.4); wstega(tor_yz(LEK_D), lambda i: -33, lambda i: 33, kosc)
    su = lambda i: 120 - 103 * (i / 30) if i < 18 else 58.2 - 42 * min(1, (i / 30 - .6) / .2); wstega(tor_yz(LEK_N), lambda i: -su(i), su, marmur)
    for y in (1640, 1880): z1 = brzuch(y, 8, 'zewnetrzna')[1]; lico([(y - 34, _z_leku(y) - 24), (y + 34, _z_leku(y) - 24), (y + 34, z1 - 80), (y + 40, z1 - 80), (y + 62, z1 - 34), (y - 62, z1 - 34), (y - 40, z1 - 80), (y - 34, z1 - 80)], marmur)
    lico([(1046, _z_leku(1126) - 30), (1206, _z_leku(1126) - 30), (1206, -1005), (1046, -1005)], marmur); lico([(1062, 402), (1114, 402), (1105, 421), (1098, 484), (1088.8, 571), (1087.2, 571), (1078, 484), (1071, 421)], marmur)
    lico([(2700, -2380), (2760, -2380), (2860, -2230), (2898, -2060), (2560, -2060), (2600, -2230)], kosc)
    return gotowe('Akwedukt · przyczółek', 'przeslo')


def pod_torem():
    belka(); zebra_oporowe(); zebra_planety(); lek_nosny(); filar_i_leki(); arkada_dolna(); pas_posredni(); galeria()


def przeslo():
    pod_torem(); arkada_gorna(); szyba_ekranu(EKRAN_ARKADY); return [gotowe('Akwedukt · przęsło', 'przeslo'), ekran('Ekran · arkada akweduktu', 'przeslo', EKRAN_ARKADY)]


def przeslo_z_rozeta():
    pod_torem(); arkada_gorna(False); rozeta(); belweder(); return gotowe('Akwedukt · przęsło z rozetą', 'wyroznione')
