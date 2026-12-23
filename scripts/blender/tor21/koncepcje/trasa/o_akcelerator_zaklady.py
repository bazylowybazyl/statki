# PAS FABRYCZNY, ZAKŁADY na placu za rozdzielnią (Y 2338–2884, wierzch Z = 252): tam, gdzie jest prąd przyspieszacza, stoją piece indukcyjne,
# walcownia z pasmem żaru i chłodnią, plac wyrobów z suwnicami, zasobniki i żagle radiatorów.
# Kształty mówią tym samym językiem co jarzma: hala to mniejsza litera C otwarta na tor, piece mają te same miedziane zwoje, tylko między nimi
# zamiast cyjanu świeci żar. Światło biegnie wzdłuż toru (pasmo, chłodnia, listwy) albo powtarza się rzadziej niż co 500 m.
import math
import random
import warsztat as w
import o_akcelerator_bryly as b
from o_akcelerator_bryly import pudlo, rura, rura_x, toczone, barierka, wygladz, Luk, graniastoslup

D = 252.0
# Żar: od białego przy wylocie z pieca do ciemnej czerwieni stygnącego wyrobu.
ZAR = [w.nowy_kolor(f'AF • żar {i}', c, .81) for i, c in enumerate(((1.0, .60, .24), (1.0, .36, .075), (.80, .17, .022), (.40, .058, .008), (.15, .018, .004), (.045, .007, .003)))]
SWIETLIK = [w.nowy_kolor(f'AF • świetlik {i}', c, .61) for i, c in enumerate(((.78, .43, .17), (.52, .27, .10), (.27, .15, .07), (.60, .40, .22)))]      # szyby szedów: ciepłe światło od środka, każda inna
OCHRA = w.nowy_kolor('AF • ochra suwnic', (.60, .33, .05), .11)
WNETRZE = w.nowy_kolor('AF • wnętrze hali', (.20, .195, .185))
KONTENERY = [w.nowy_kolor('AF • kontener ' + n, c) for n, c in (('kość', (.60, .56, .48)), ('biel', (.66, .67, .66)), ('granat', (.055, .105, .165)), ('ochra', (.34, .19, .045)), ('patyna', (.075, .175, .170)), ('grafit', (.12, .14, .16)))]
STAL_WYROBU = w.nowy_kolor('AF • stal wyrobu', (.30, .33, .36), .17); STAL_CIEMNA = w.nowy_kolor('AF • stal po walcowaniu', (.105, .11, .125), .17)


# ── Hala: skorupa w kształcie litery C, otwarta na tor ──
H = Luk([(2824, 252, 2876, 252), (2836, 430, 2888, 440), (2798, 572, 2846, 624), (2696, 660, 2722, 724), (2556, 692, 2556, 758), (2420, 668, 2392, 730)], 10)
Y_WALCOWNI = 2650.0


def szedy(x0, x1, t0=.56, t1=.885, wys=46.0):
    """Jeden ząb dachu: pionowe szkło ku nadlatującym, za nim połać opadająca w kierunku lotu."""
    k = 3; sek = []
    for i in range(k + 1):
        t = t0 + (t1 - t0) * i / k; sek.append([(x0, *H.p(t, (1, 0))), (x0, *H.p(t, (1, wys))), (x1, *H.p(t, (1, 4)))])
    b.loft(sek, b.BIEL_C); H.bryla(t0 + .004, t1 - .004, (1, 5), (1, wys - 3), x0 - 2, x0 + .5, b.GRAFIT, 3); n = 9; q = (t1 - t0 - .012) / n; los = random.Random(int(x0 * 7))
    for i in range(n):                                                                                     # szkło w szprosach: dwa rzędy szyb
        for h0, h1 in ((8, wys * .46), (wys * .46 + 3, wys - 6)):
            u = t0 + .006 + i * q; p = [(x0 - 2.8, *H.p(uu, (1, hh))) for uu, hh in ((u + .0015, h0), (u + q - .0015, h0), (u + q - .0015, h1), (u + .0015, h1))]; w.emit(p, [(0, 1, 2, 3)], los.choice(SWIETLIK))
    a, c = H.p(t0 + .02, (1, 26)), H.p(t1 - .02, (1, 26)); pudlo((x0 + x1) / 2 - 12, (x0 + x1) / 2 + 12, c[0] + 20, a[0] - 20, min(a[1], c[1]) - 4, min(a[1], c[1]) + 9, w.vent, 3)
    H.bryla(t0 - .004, t1 + .004, (1, wys - 4), (1, wys + 3), x0 - 7, x0 + 5, b.POPIEL, 3); H.bryla(t0, t1, (1, 0), (1, 7), x0 - 7, x0 + 3, b.POPIEL, 3)


def litery(t, x, y, z, wys, m=None, gl=.3):
    """Napis licem ku nadlatującemu okrętowi, środek w (x, y, z)."""
    with b.ku_oku(x, y, z), b.uklad(lambda xx, y_, q: (xx, y_ * gl, q)): w.napis(t, 0, 0, 0, wys, m or w.enamel)


def hala(x0, x1, przesel, brama='', chlodnia=.30, klatki=5, piec_x=170.0):
    """Hala od x0 do x1: żebra, ściana z oknami i galeriami, dach z szedami; w środku piec grzewczy, walce, chłodnia prętów i suwnice."""
    k = (x1 - x0) / przesel; los = random.Random(przesel)
    pudlo(x0 - 20, x1 + 8, 2378, 2876, D - 2, D + 5, b.POPIEL); pudlo(x0 - 20, x1 + 8, 2376, 2380, D + 3, D + 8, b.CIEPLE)
    H.bryla(.0, .985, (0, 8), (1, -10), x0 + 4, x1 - 4, WNETRZE, 14)                                       # skorupa
    H.bryla(0, .155, (1, -10), (1, -2), x0, x1, b.BIEL, 2)
    for t in (.165, .205, .245): H.bryla(t, t + .030, (1, -10), (1, -5), x0, x1, b.OKNA, 1); H.bryla(t + .030, t + .040, (1, -10), (1, 3), x0, x1, b.BIEL, 1)
    for i in range(przesel):                                                                                # poszycie: arkusz na każdym polu, co któryś z czerpnią
        a, c = x0 + i * k + 8, x0 + (i + 1) * k - 8
        H.bryla(.295, .42, (1, -10), (1, -1), a, c, b.KOSC if i % 4 == 1 else b.BIEL, 2); H.bryla(.427, .55, (1, -10), (1, -1), a, c, b.BIEL if i % 3 else b.BIEL_C, 2)
        if i % 3 == 1: H.bryla(.44, .53, (1, -2), (1, 6), a + 14, c - 14, w.vent, 1)
        if i % 4 == 2: H.bryla(.05, .11, (1, -3), (1, 9), a + 12, c - 12, b.POPIEL, 1)
    H.bryla(.90, 1.0, (0, -6), (1, 4), x0, x1, b.BIEL, 3); H.bryla(.945, .962, (0, -12), (0, -6), x0 + 6, x1 - 6, b.CIEPLE, 1)
    H.bryla(.992, 1.006, (0, -7), .06, x0, x1, b.MOSIADZ, 1); H.bryla(.992, 1.006, .94, (1, 7), x0, x1, b.MOSIADZ, 1); H.bryla(.996, 1.004, .30, .52, x0 + 18, x1 - 18, b.OKNA, 1); H.bryla(.996, 1.008, .56, .60, x0 + 14, x1 - 14, b.POPIEL, 1)      # czoło okapu: okna sterowni w białym gzymsie
    for t in (.235, .60): H.bryla(t, t + .010, (0, -10), (0, -2), x0 + 6, x1 - 6, b.CIEPLE, 1)
    for i in range(przesel + 1):                                                                            # żebra; przy bramach grube, z mosiężnym obrzeżem
        x = x0 + i * k; g = 15 if i in (0, przesel) else 6
        H.bryla(0, 1, (0, -20), (1, 10 if g > 6 else 8), x - g, x + g, b.BIEL if g > 6 else b.POPIEL, 13 if g > 6 else 9, 3 if g > 6 else 0)
    for x in (x0 - 18, x1 + 14): H.bryla(0, 1.004, (0, -23), (0, -14), x, x + 4, b.MOSIADZ, 12)
    for i in range(przesel): szedy(x0 + i * k + 13, x0 + (i + 1) * k - 10)
    # ściana tylna od środka: dwie galerie z oknami i poręczą
    for z in (372, 470): pudlo(x0 + 8, x1 - 8, 2786, 2834, z - 5, z, b.POPIEL); barierka(x0 + 10, x1 - 10, 2788, z, krok=60); pudlo(x0 + 10, x1 - 10, 2822, 2830, z + 10, z + 34, b.OKNA)
    # suwnice pomostowe
    pudlo(x0, x1, 2436, 2450, 604, 618, b.TYTAN); pudlo(x0, x1, 2770, 2786, 588, 604, b.TYTAN)
    for f in (.36, .74):
        x = x0 + (x1 - x0) * f; y = 2540 + 90 * f
        for d in (-17, 17): pudlo(x + d - 5, x + d + 5, 2440, 2782, 618, 640, OCHRA)
        pudlo(x - 28, x + 28, y - 24, y + 24, 636, 654, b.BIEL); pudlo(x - 26, x - 8, 2452, 2476, 592, 616, b.OKNA)
        for d in (-8, 8): rura([(x + d, y, 636), (x + d, y, 470)], 1.8, b.STAL, 4, konce=False)
        pudlo(x - 22, x + 22, y - 9, y + 9, 456, 470, OCHRA)
    # ciąg walcowniczy: piec grzewczy, pasmo, klatki
    y = Y_WALCOWNI; xp = x0 + piec_x; w.block(x0 + piec_x * .5 + 14, y, D + 4, piec_x - 30, 170, 130, b.BIEL, 16, 12); w.block(x0 + piec_x * .5 + 14, y, D + 134, piec_x * .5, 90, 22, w.vent, 8, 6); wrota(x0 + 28, y, D + 8, 104, 74, 0); pudlo(x0 + 34, xp - 6, y - 87, y - 84, D + 84, D + 104, b.OKNA)
    for q in (.3, .7): rura(wygladz([(x0 + piec_x * q, y - 60, D + 134), (x0 + piec_x * q, y - 60, D + 190), (x0 + piec_x * q, 2776, D + 190)], 30, 4), 9, b.MIEDZ, 8)
    pasmo(xp - 8, x1 + 4, y, (0, 2), [xp + 70 + i * (x1 - xp - 120) / max(1, klatki - 1) * .72 for i in range(klatki)])
    # chłodnia: ruszt z prętami wzdłuż toru, najgorętsze przy walcach
    xc = x0 + (x1 - x0) * chlodnia; pudlo(xc, x1 - 14, 2392, 2560, D + 5, D + 16, b.GRAFIT)
    for i in range(9): pudlo(xc + 8 + (i % 3) * 9, x1 - 22 - (i % 2) * 14, 2399 + i * 18, 2409 + i * 18, D + 19, D + 27, STAL_WYROBU if i < 3 else ZAR[4] if i < 5 else ZAR[3] if i < 7 else ZAR[2])
    for i in range(int((x1 - xc) // 60)): pudlo(xc + 20 + i * 60, xc + 25 + i * 60, 2392, 2560, D + 14, D + 20, b.POPIEL)
    kregi(x0 + 10, xc - 20, 2404, 3, 14, 34, ziarno=przesel)
    if brama:                                                                                                # tablica nad bramą
        yt = 2520; sz = 32 * .9 * len(brama) + 24; pudlo(x0 - 24, x0 - 16, yt - sz / 2, yt + sz / 2, 704, 752, b.GRAFIT); pudlo(x0 - 26, x0 - 15, yt - sz / 2 - 4, yt + sz / 2 + 4, 750, 756, b.MOSIADZ); litery(brama, x0 - 30, yt, 728, 32)


def pasmo(x0, x1, y, zar, klatki):
    """Samotok z rozżarzoną wstęgą, która stygnie w kierunku lotu; nad nią klatki walcownicze z miedzianymi silnikami."""
    n = 4; pudlo(x0, x1, y - 44, y + 44, D + 4, D + 26, b.GRAFIT)
    for s in (-1, 1): pudlo(x0, x1, y + s * 42 - 4, y + s * 42 + 4, D + 26, D + 38, b.TYTAN)
    for i in range(n):
        a, c = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; m = ZAR[min(4, round(zar[0] + (zar[1] - zar[0]) * i / (n - 1)))]
        pudlo(a, c, y - 28 + i, y + 28 - i, D + 28, D + 40 - i * 2, m)
    for x in klatki: klatka(x, y)


def klatka(x, y):
    """Klatka walcownicza: rama, walce, śruby docisku, silnik od strony kosmosu."""
    for s in (-1, 1): w.block(x, y + s * 62, D + 4, 46, 30, 150, b.BIEL, 8, 0); w.block(x, y + s * 62, D + 154, 34, 22, 22, OCHRA, 5, 4)
    w.block(x, y, D + 142, 54, 170, 30, b.BIEL, 9, 7); pudlo(x - 28, x + 28, y - 86, y + 86, D + 126, D + 131, b.MOSIADZ)
    for z in (D + 58, D + 78, D + 112): toczone((x, y - 50, z), (0, 1, 0), [(0, 9 if z == D + 58 else 16), (100, 9 if z == D + 58 else 16)], b.STAL, 8, False)
    toczone((x, y + 76, D + 60), (0, 1, 0), [(0, 14), (14, 14), (14, 30), (74, 30), (82, 20)], b.MIEDZ, 10)


# ── Piec indukcyjny ──
def piec(x, y, r=96.0, h=540.0, zwojow=13, z=D, zar=1, nr=None, pomosty=True):
    """Pionowy piec: ceramiczny tygiel w miedzianych zwojach, żar widać w szczelinach między nimi. Kopuła, kołnierze, ściągi, pomosty z poręczą."""
    w.block(x, y, z, r * 2.5, r * 2.0, r * .42, b.POPIEL, r * .6, 8); wrota(x - r * 1.25, y, z, r * .8, r * .34, 0)
    zd, zg = z + r * .95, z + h - r * .92; n = 20
    toczone((x, y, z + r * .42), (0, 0, 1), [(0, r * 1.02), (r * .20, r * 1.17), (r * .40, r * 1.17), (r * .47, r * 1.0)], b.BIEL, n)
    toczone((x, y, zd - 6), (0, 0, 1), [(0, r * .82), (zg - zd + 12, r * .82)], ZAR[zar], n, False)            # rozżarzony rdzeń
    k = (zg - zd) / zwojow
    for i in range(zwojow):
        zz = zd + i * k; toczone((x, y, zz + k * .10), (0, 0, 1), [(0, r * .86), (k * .10, r * 1.0), (k * .40, r * 1.07), (k * .70, r * 1.0), (k * .80, r * .86)], b.MIEDZ if i % 4 else b.MIEDZ_J, n, False)
    toczone((x, y, zg), (0, 0, 1), [(0, r * 1.0), (5, r * 1.17), (r * .22, r * 1.17), (r * .28, r * 1.06), (r * .50, r * .98), (r * .72, r * .74), (r * .84, r * .40)], b.BIEL, n)
    for q in (zd - 8, zg + 3): toczone((x, y, q), (0, 0, 1), [(0, r * 1.19), (9, r * 1.19)], b.MOSIADZ, n)
    toczone((x, y, zg + r * .30), (0, 0, 1), [(0, r * 1.07), (13, r * 1.05)], b.OKNA, n, False)
    for i in range(6): a = 2 * math.pi * (i + .25) / 6; q = r * 1.14; rura([(x + q * math.cos(a), y + q * math.sin(a), zd - 10), (x + q * math.cos(a), y + q * math.sin(a), zg + 10)], 6, b.GRAFIT, 4, konce=False)
    toczone((x, y, zg + r * .80), (0, 0, 1), [(0, r * .30), (34, r * .26), (34, r * .37), (44, r * .37), (44, r * .18)], b.STAL, 12)          # zawór próżniowy
    if pomosty:
        for q in (zd - 8, zg - 2):                                                                          # pomosty wokół pieca na czterech słupach
            toczone((x, y, q - 5), (0, 0, 1), [(0, r * 1.18), (0, r * 1.44), (5, r * 1.44), (5, r * 1.18), (0, r * 1.18)], b.POPIEL, n, False); toczone((x, y, q + 5.2), (0, 0, 1), [(0, r * 1.425), (1.2, r * 1.425)], b.STAL, n, False)
        for a in (.79, 2.36, 3.93, 5.50): px, py = x + r * 1.38 * math.cos(a), y + r * 1.38 * math.sin(a); pudlo(px - 5, px + 5, py - 5, py + 5, z, zg - 6, b.TYTAN)
    if nr: pudlo(x - r * 1.22, x - r * .96, y - 34, y + 34, zg + r * .30, zg + r * .30 + 46, b.GRAFIT); litery(nr, x - r * 1.22 - 6, y, zg + r * .30 + 23, 34)


def kadz(x, y, z, r=34.0):
    """Kadź na wózku albo pod suwnicą: ciemny płaszcz, rozżarzone lustro metalu."""
    toczone((x, y, z), (0, 0, 1), [(0, 0), (0, r * .70), (6, r * .82), (r * 1.7, r), (r * 1.8, r * 1.08), (r * 1.95, r * 1.08), (r * 1.95, r * .98), (r * 1.70, r * .98)], b.GRAFIT, 16, False); toczone((x, y, z + r * 1.72), (0, 0, 1), [(0, r * .98), (1, .1)], ZAR[0], 16, False)
    toczone((x, y, z + r * 1.0), (0, 0, 1), [(0, r * .88), (0, r * .96), (7, r * .98), (7, r * .88)], b.MOSIADZ, 16, False)
    for s in (-1, 1): toczone((x, y + s * r * 1.02, z + r * 1.1), (0, s, 0), [(0, 7), (11, 7)], b.STAL, 8)


def suwnica(x, y0, y1, zs, ladunek=None, z=D, rozst=58.0, wozek=.42):
    """Suwnica bramowa nad placem, mosty w poprzek toru: smukłe białe nogi, podwójny dźwigar, wózek z kabiną, ładunek na linach."""
    for y in (y0, y1):
        for s in (-1, 1): w.beam((x + s * rozst, y, z + 8), (x + s * 16, y, zs), 10, b.BIEL, 14); pudlo(x + s * rozst - 17, x + s * rozst + 17, y - 9, y + 9, z, z + 12, b.GRAFIT); pudlo(x + s * rozst - 9, x + s * rozst + 9, y - 8, y + 8, z + 12, z + 26, OCHRA)
        for f in (.42, .74): q = rozst + (16 - rozst) * f; pudlo(x - q, x + q, y - 4, y + 4, z + (zs - z) * f, z + (zs - z) * f + 8, b.BIEL)
    for s in (-1, 1):
        pudlo(x + s * 16 - 6, x + s * 16 + 6, y0 - 34, y1 + 34, zs, zs + 24, b.BIEL); pudlo(x + s * 23 - 1, x + s * 23 + 1, y0 - 34, y1 + 34, zs + 9, zs + 14, OCHRA)
    for y in (y0 - 38, y1 + 34): pudlo(x - 24, x + 24, y, y + 4, zs - 3, zs + 27, OCHRA)
    y = y0 + (y1 - y0) * wozek; w.block(x, y, zs + 24, 52, 46, 18, b.BIEL, 8, 4); pudlo(x - 18, x + 18, y - 52, y - 28, zs - 30, zs - 6, b.OKNA); pudlo(x - 20, x + 20, y - 54, y - 26, zs - 6, zs - 2, OCHRA)
    pudlo(x - 4, x + 4, y0 - 26, y0 - 20, zs + 24, zs + 30, b.CZERWONE)
    if ladunek:
        zl = z + (zs - z) * .30
        for s in (-1, 1): rura([(x + s * 14, y, zs + 8), (x + s * 14, y, zl + 66)], 1.6, b.STAL, 4, konce=False)
        pudlo(x - 24, x + 24, y - 8, y + 8, zl + 58, zl + 68, OCHRA); ladunek(x, y, zl)


# ── Place: wyroby i kontenery ──
def kregi(x0, x1, y, rzedy=2, r=14.0, dl=30.0, ziarno=1, ciemne=.22):
    """Kręgi blachy w rzędach na siodłach; świeżo zwinięte są ciemne od zgorzeliny."""
    los = random.Random(ziarno); k = r * 2.35; n = int((x1 - x0) // k)
    for j in range(rzedy):
        yy = y + j * (dl + 14); pudlo(x0, x1, yy - dl * .3, yy + dl * .3, D, D + 7, b.GRAFIT); luka = los.randrange(3, 9)
        for i in range(n):
            if i % 9 == luka or los.random() < .06: continue
            x = x0 + (i + .5) * k; m = STAL_CIEMNA if los.random() < ciemne else STAL_WYROBU
            toczone((x, yy - dl / 2, D + 6 + r), (0, 1, 0), [(dl * .7, 0), (0, r * .42), (0, r), (dl, r), (dl, 0)], m, 10, False)


def kontenery(x0, x1, y0, y1, ziarno=1, najwyzej=5, wym=(38.0, 15.0, 15.0), odstep=(4.0, 2.5)):
    """Stosy kontenerów w blokach z ulicami między nimi; w bloku przeważa jedna barwa."""
    los = random.Random(ziarno); dx, dy, dz = wym; nx, ny = int((x1 - x0) // (dx + odstep[0])), int((y1 - y0) // (dy + odstep[1]))
    for i in range(nx):
        if i % 5 == 4: continue
        if i % 5 == 0: glowna = [los.choice(KONTENERY) for _ in range(ny // 5 + 1)]; wysoki = [los.choice((2, 3, najwyzej - 1, najwyzej)) for _ in range(ny // 5 + 1)]
        for j in range(ny):
            if j % 5 == 4: continue
            h = max(0, min(najwyzej, wysoki[j // 5] + los.choice((-1, 0, 0, 0)))); x, y = x0 + (i + .5) * (dx + odstep[0]), y0 + (j + .5) * (dy + odstep[1])
            q = 0
            while q < h:                                                                   # kilka jednakowych kontenerów w pionie to jedna bryła
                ile = min(h - q, los.choice((1, 1, 2))); m = glowna[j // 5] if los.random() < .62 else los.choice(KONTENERY)
                z0, z1 = D + q * (dz + 1), D + (q + ile) * (dz + 1) - 1; v = [(x + sx * dx / 2, y + sy * dy / 2, zz) for zz in (z0, z1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                w.emit(v, [(0, 1, 5, 4), (3, 0, 4, 7), (1, 2, 6, 5), (2, 3, 7, 6), (4, 5, 6, 7)], m); q += ile      # wszystkie boki i wierzch: w szparach między stosami widać także te od sąsiada


def silosy(x0, n, y, r, h, m=None, krok=None):
    """Zasobniki rudy i topników: gładkie walce ze stożkiem, pas okien klatki schodowej, mosiężne obręcze, przenośnik na szczycie."""
    krok = krok or r * 2.18
    for i in range(n):
        x = x0 + i * krok; toczone((x, y, D), (0, 0, 1), [(0, r * .62), (h * .12, r), (h * .82, r), (h * .94, r * .42), (h, r * .34)], m or b.BIEL_G, 20)
        for q in (.16, .48, .78): toczone((x, y, D + h * q), (0, 0, 1), [(0, r + 3), (6, r + 3), (6, r - .5)], b.MOSIADZ if q == .78 else b.POPIEL, 20, False)
        pudlo(x - r - 6, x - r + 6, y - r * .14, y + r * .14, D + h * .18, D + h * .80, b.OKNA); pudlo(x - r * .13, x + r * .13, y - r - 5, y - r + 6, D + h * .18, D + h * .80, b.OKNA)
        for a in (.8, 2.35, 3.9, 5.5): pudlo(x + r * .8 * math.cos(a) - 5, x + r * .8 * math.cos(a) + 5, y + r * .8 * math.sin(a) - 5, y + r * .8 * math.sin(a) + 5, D, D + h * .16, b.TYTAN)
    xa, xb = x0 - r * .5, x0 + (n - 1) * krok + r * .5; pudlo(xa, xb, y - 17, y + 17, D + h * .99, D + h * .99 + 28, b.BIEL, 5); pudlo(xa + 4, xb - 4, y - 18.5, y - 16.5, D + h * .99 + 9, D + h * .99 + 19, b.OKNA)


def zagle(x0, x1, y=2842.0, z0=D + 34, z1=640.0, n=4):
    """Żagle radiatorów: wysokie, cienkie płyty wzdłuż toru; u nasady tlą się ciemną czerwienią, bo oddają ciepło pieców."""
    k = (x1 - x0) / n
    for i in range(n):
        xa, xb = x0 + i * k + 7, x0 + (i + 1) * k - 7; Y = lambda z: y + 40 * (z - z0) / (z1 - z0); sc = min(60, (xb - xa) * .3)
        v = [(x, Y(z) + d, z) for d in (-3, 3) for x, z in ((xa, z0), (xb, z0), (xb, z1 - sc), (xb - sc, z1), (xa + sc * .3, z1), (xa, z1 - sc * .3))]
        w.emit(v, [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6)] + [(6 + q, 6 + (q + 1) % 6, (q + 1) % 6, q) for q in range(6)], b.TYTAN)
        ile = max(9, round((z1 - z0) / 24))
        for q in range(ile):                                                           # rurki czynnika: dół gorący, góra zimna
            z = z0 + 16 + q * (z1 - z0 - sc - 24) / (ile - 1); m = ZAR[3] if q == 0 else ZAR[4] if q < 3 else ZAR[5] if q < 5 else b.STAL if q % 4 else b.POPIEL
            pudlo(xa + 10, xb - 10, Y(z) - 8, Y(z) - 3, z - 2.6, z + 2.6, m); pudlo(xa + 10, xb - 10, Y(z) + 3, Y(z) + 8, z - 2.6, z + 2.6, m)
        for x, zz in ((xa, z1 - sc * .3), (xb, z1 - sc)): rura([(x, Y(z0), z0 - 34), (x, Y(zz), zz)], 7, b.MIEDZ, 6)
        for f in (.33, .67): x = xa + (xb - xa) * f; pudlo(x - 2.5, x + 2.5, Y(z0) - 9, Y(z0) - 5, z0, z0 + 6, b.POPIEL); rura([(x, Y(z0 + 8) - 10, z0 + 8), (x, Y(z1 - 12) - 10, z1 - 12)], 3, b.POPIEL, 4)
    rura_x(y, z0 - 16, 16, x0, x1, b.BIEL, 10)
    for i in range(n + 1): w.block(x0 + i * k, y, D, 34, 42, 24, b.POPIEL, 8, 0)


def hala_mala(x0, x1, y0, y1, h, m=None, brama=False, pieter=2):
    """Hala pomocnicza: biała bryła ze ściętymi krawędziami, gzymsy, pasy okien, czerpnie na dachu; brama z żarem ku nadlatującym."""
    x, y = (x0 + x1) / 2, (y0 + y1) / 2; w.block(x, y, D, x1 - x0, y1 - y0, h, m or b.BIEL, 16, 12)
    for i in range(pieter):
        z = D + h * (.26 + .56 * i / max(1, pieter - 1 or 1)) if pieter > 1 else D + h * .5
        pudlo(x0 + 18, x1 - 18, y0 - 2, y0 + 4, z, z + 15, b.OKNA); pudlo(x0 + 14, x1 - 14, y0 - 6, y0 + 4, z - 5, z - 1, b.POPIEL); pudlo(x0 - 2, x0 + 4, y0 + 18, y1 - 18, z, z + 15, b.OKNA)
    pudlo(x0 + 10, x1 - 10, y0 - 4, y0 + 4, D + 8, D + 11, b.CIEPLE); pudlo(x0 + 12, x1 - 12, y0 - 3, y0 + 3, D + h - 18, D + h - 14, b.MOSIADZ)
    n = max(1, int((x1 - x0) // 96))
    for i in range(n): q = x0 + (i + .5) * (x1 - x0) / n; w.block(q, y + (y1 - y0) * .08, D + h, 50, (y1 - y0) * .46, 14, w.vent if i % 2 else b.POPIEL, 6, 4); toczone((q, y - (y1 - y0) * .30, D + h), (0, 0, 1), [(0, 9), (16, 9), (16, 13), (22, 13)], b.STAL, 8)
    if brama: wrota(x0, y, D, min(84, (y1 - y0) * .6), h * .56)


def wrota(x, y, z, sz, wys, zar=1):
    """Otwarta brama w ścianie czołowej (ku −X): biała rama, w głębi żar jaśniejszy przy posadzce."""
    pudlo(x - 5, x + 1, y - sz / 2 - 7, y + sz / 2 + 7, z, z + wys + 7, b.POPIEL); pudlo(x - 6.5, x - 4.5, y - sz / 2, y + sz / 2, z + 2, z + wys * .5, ZAR[zar]); pudlo(x - 6.2, x - 4.5, y - sz / 2, y + sz / 2, z + wys * .5, z + wys, ZAR[zar + 1])
    pudlo(x - 12, x - 4, y - sz / 2 - 12, y + sz / 2 + 12, z + wys + 2, z + wys + 11, b.MOSIADZ)
    for s in (-1, 1): pudlo(x - 12, x - 4, y + s * (sz / 2 + 7) - 5, y + s * (sz / 2 + 7) + 5, z, z + wys + 7, b.BIEL)


def sztaple(x0, x1, y0, y1, ziarno=1):
    """Stosy kęsów i blach: niskie, długie wzdłuż toru."""
    los = random.Random(ziarno); x = x0
    while x < x1 - 60:
        dl = los.choice((58, 84, 112)); y = y0
        while y < y1 - 12:
            sz = los.choice((13, 18, 24))
            if los.random() > .14:
                h = los.choice((9, 16, 24, 31)); pudlo(x, min(x1, x + dl), y, y + sz, D + 4, D + 4 + h, STAL_WYROBU if los.random() < .6 else STAL_CIEMNA); [pudlo(q - 2, q + 2, y - 1.5, y + sz + 1.5, D, D + 4 + h * .5, b.GRAFIT) for q in (x + dl * .2, x + dl * .8)]
            y += sz + 7
        x += dl + 12


def uzbrojenie(x0, x1, y0, y1, ile, ziarno=1):
    """Drobiazg placu, który daje skalę: szafy, sprężarki, zawory, włazy, kominki, małe zbiorniki."""
    los = random.Random(ziarno)
    for i in range(ile):
        x = x0 + (i + los.uniform(.2, .8)) * (x1 - x0) / ile; y = los.uniform(y0, y1); q = los.randrange(6)
        if q == 0: w.block(x, y, D, los.uniform(14, 30), 11, los.uniform(9, 17), los.choice((b.BIEL, b.BIEL_C, b.POPIEL)), 2.5, 1.5)
        elif q == 1: toczone((x, y, D), (0, 0, 1), [(0, 6), (15, 6), (15, 9), (20, 9), (21, 3)], b.STAL, 8)
        elif q == 2: toczone((x - 14, y, D + 9), (1, 0, 0), [(0, 4), (5, 8), (23, 8), (28, 4)], b.BIEL_G, 10); pudlo(x - 9, x + 9, y - 6, y + 6, D, D + 4, b.TYTAN)
        elif q == 3: pudlo(x - 11, x + 11, y - 8, y + 8, D, D + 2, OCHRA if los.random() < .4 else w.vent)
        elif q == 4: rura(wygladz([(x, y, D), (x, y, D + 15), (x + 26, y, D + 15), (x + 26, y, D)], 7, 2), 3, los.choice((b.MIEDZ, b.MOSIADZ, b.BIEL)), 6)
        else: w.block(x, y, D, 16, 13, 24, b.BIEL, 3, 2); pudlo(x - 8.6, x - 7.6, y - 4, y + 4, D + 13, D + 19, b.OKNA)


def rurociag_placu(x0, x1, y=2700.0, petle=2):
    """Rury technologiczne na niskich podporach, z pętlami kompensacyjnymi."""
    k = (x1 - x0) / petle
    for j, (d, r, m) in enumerate(((0, 8, b.BIEL_G), (19, 6, b.MIEDZ), (35, 6, b.MOSIADZ))):
        p = [(x0, y + d, D + 24)]
        for i in range(petle): x = x0 + (i + .5) * k; g = 34 - j * 9; p += [(x - g, y + d, D + 24), (x - g, y + d, D + 74 - j * 9), (x + g, y + d, D + 74 - j * 9), (x + g, y + d, D + 24)]
        rura(wygladz(p + [(x1, y + d, D + 24)], 14, 2), r, m, 7)
    n = max(2, round((x1 - x0) / 62))
    for i in range(n + 1): x = x0 + 5 + i * (x1 - x0 - 10) / n; pudlo(x - 3, x + 3, y - 12, y + 46, D + 12, D + 17, b.TYTAN); pudlo(x - 3, x + 3, y - 10, y - 5, D, D + 12, b.TYTAN); pudlo(x - 3, x + 3, y + 39, y + 44, D, D + 12, b.TYTAN)


def pojazdy(xs, y=2358.0):
    """Wózki transportowe na drodze przy krawędzi placu: platforma, kabina, światła."""
    for i, x in enumerate(xs):
        pudlo(x - 18, x + 18, y - 6, y + 6, D + 1.5, D + 5, b.GRAFIT); pudlo(x + 11, x + 18, y - 6, y + 6, D + 5, D + 14, b.BIEL); pudlo(x - 17, x + 8, y - 5.6, y + 5.6, D + 5, D + 15, KONTENERY[i % 5]); pudlo(x - 18.8, x - 18, y - 5, y + 5, D + 3, D + 6, b.CZERWONE); pudlo(x + 18, x + 19, y - 5, y + 5, D + 3, D + 6, b.BIALE)


def droga(x0, x1, y=2358.0):
    """Droga obsługi przy froncie placu: ciemna nawierzchnia z ciągłą linią światła."""
    pudlo(x0, x1, y - 14, y + 14, D - 1, D + 1, b.GRAFIT); pudlo(x0, x1, y - .8, y + .8, D + 1, D + 1.6, b.BIALE)


def barka(x, y, z, k=1.0):
    """Barka towarowa w doku przy krawędzi placu: kręgosłup, dwa piętra ładowni po bokach, mostek, trzy dysze, cumy w kształcie litery C."""
    los = random.Random(9); dl, sz = 38.0, 15.0; P = lambda a, c, y0, y1, z0, z1, m, f=0: pudlo(x + a * k, x + c * k, y + y0 * k, y + y1 * k, z + z0 * k, z + z1 * k, m, f)
    P(-150, 130, -7, 7, -12, 14, b.TYTAN)
    for i in range(6):
        a = -142 + i * 43
        P(a - 4.5, a - 1.5, -27, 27, -19, 21, b.POPIEL)
        for s in (-1, 1):
            for h in (0, 1): P(a, a + dl, *sorted((s * 8, s * 24)), -17 + h * 18.5, -17 + h * 18.5 + 17, los.choice(KONTENERY[:3] if (i + h) % 3 else KONTENERY), 1.5)
    P(-152, 118, -3, 3, 20, 25, b.BIEL)
    b.loft([[(x + dx * k, y + q * h * k, z + (v * hz + g) * k) for q, v in ((-1, -.8), (-.6, -1), (.6, -1), (1, -.8), (1, .3), (.6, 1), (-.6, 1), (-1, .3))] for dx, h, hz, g in ((114, 25, 19, 1), (124, 31, 24, 2), (160, 29, 23, 2), (186, 18, 14, -1), (200, 7, 5, -4))], b.BIEL)
    P(126, 158, -31.4, 31.4, 6, 11, b.OKNA); P(150, 170, -13, 13, 23, 31, b.BIEL, 3); P(167, 171, -11, 11, 25, 30, b.OKNA); P(120, 123.5, -30, 30, -21, 26, b.MOSIADZ)
    w.block(x - 172 * k, y, z - 24 * k, 40 * k, 56 * k, 50 * k, b.BIEL_C, 12 * k, 5 * k)
    for d in (-17, 0, 17): toczone((x - 190 * k, y + d * k, z + k), (-1, 0, 0), [(0, 5 * k), (6 * k, 8 * k), (16 * k, 9.5 * k), (11 * k, 8 * k)], b.GRAFIT, 10, False); toczone((x - 201 * k, y + d * k, z + k), (-1, 0, 0), [(0, 8 * k), (.5 * k, .1)], b.POLE[2], 10, False)
    for a in (-92, 38):                                                                                    # cumy: słup, ramię dołem i szczęka
        P(a - 6, a + 6, 34, 44, (D - z) / k, 12, b.POPIEL, 2); P(a - 8, a + 8, -30, 44, -34, -24, b.POPIEL, 2); P(a - 8, a + 8, -36, -28, -34, -6, OCHRA, 2); P(a - 8, a + 8, 27, 36, -10, 12, OCHRA, 2); P(a - 9, a + 9, -5, 9, (D - z) / k, -33, b.TYTAN)
