# TUNEL „AKCELERATORA”: wnętrze magnesu. Dwa pierścienie jarzm na segment, uzwojenia na słupach i pod stropem, między nimi jasny strop z ciągłymi
# lampami, galerie rozdzielni od kosmosu i galerie miejskie od planety. W studni pierścień otwiera się w literę C, a za nim schodzą tarasy miasta.
import math
import random
import warsztat as w
import bryly as b
import tor
from powloka import czesc
from bryly import pudlo, pasek, rura, rura_x, toczone, izolator, barierka, wygladz, Luk, graniastoslup

L = 946.0
HX = 104.0
XP = (-473.0, 473.0)                                   # pierścienie w segmencie
# Pierścień obiega skrajnię pasa głównego: od spodu, słupem od kosmosu, pod stropem, słupem od planety i z powrotem.
_pol = [(0, -640, 0, -700), (700, -640, 700, -700), (1012, -600, 1100, -698), (1040, -420, 1206, -560), (1044, 0, 1212, 0), (1042, 420, 1210, 480), (1020, 708, 1196, 790), (860, 736, 960, 848), (420, 739, 420, 848), (0, 739, 0, 848)]
R = Luk(_pol + [(-y0, z0, -y1, z1) for y0, z0, y1, z1 in _pol[-2::-1]], 10)


def _t(y, z):
    """t pierścienia najbliższe punktowi (y, z) krawędzi wewnętrznej."""
    return min((math.dist(R.p(i / 400, 0), (y, z)), i / 400) for i in range(401))[1]


T_SL = (_t(1044, -300), _t(1044, 430)); T_ST = (_t(760, 738), _t(180, 739))
UZW = [(*T_SL, 16), (*T_ST, 11), (1 - T_ST[1], 1 - T_ST[0], 11), (1 - T_SL[1], 1 - T_SL[0], 16)]


def pierscien(x, otwarty=False):
    k = _t(-520, 739) if otwarty else 1.0                                       # w studni kończy się nad pasem głównym: znów litera C
    with b.przesun(x):
        t0 = _t(700, -640); t1 = k if otwarty else 1 - t0; h = HX
        R.bryla(t0, t1, 0, 1, -h * .70, h * .70, b.TYTAN, 26, 0)
        for s in (-1, 1): R.bryla(t0, t1, (0, 5), (0, 12), s * h * .70, s * h * .745, b.CIEPLE, 26, 0)
        for a, c, n in UZW:
            if c > t1: continue
            R.bryla(a - .003, c + .003, (0, -6), (1, 4), -h * .84, h * .84, b.CZERN, None, 0)
            R.uzwojenie(a, c, n, h * .84, 6, 4, 24, b.MIEDZ, wyp=.80, nr=2, prof=b.LEKKI)
            for t in (a - .004, c + .004): R.zwoj(t, h * .88, 8, 6, 16, 26, b.BIEL, nr=2, prof=b.LEKKI)
        odc = [(t0, T_SL[0] - .008), (T_SL[1] + .008, T_ST[0] - .008), (T_ST[1] + .008, 1 - T_ST[1] - .008), (1 - T_ST[0] + .008, 1 - T_SL[1] - .008), (1 - T_SL[0] + .008, 1 - t0)]
        for a, c in odc:
            if c > t1: c = t1
            if c - a < .01: continue
            R.bryla(a, c, .16, (1, -1), -h, h, b.BIEL, None, 9)
            for s in (-1, 1):
                R.bryla(a + .003, c - .003, .52, .84, s * h * .98, s * h * 1.04, b.BIEL_C, None, 0); R.bryla(a + .006, c - .006, .32, .42, s * h * .98, s * h * 1.03, b.OKNA, None, 0)
                R.bryla(a, c, .15, .20, s * h * .7, s * h * 1.02, b.MOSIADZ, None, 0)
        if otwarty: R.bryla(k - .03, k + .004, (0, -8), (1, 0), -h * 1.02, h * 1.02, b.POPIEL, 2, 8); R.bryla(k - .028, k, (0, -13), (0, -8), -h * .6, h * .6, b.POLE[1], 2, 0)


def pierscien_pole(i, otwarty=False):
    m = b.POLE[i]
    for a, c, n in UZW:
        if otwarty and a > .5: continue
        q = (c - a) / n
        for j in range(1, n): R.zwoj(a + j * q, HX * .84, 7, 5, q * R.dl * .24, 9, m, nr=2, prof=b.TASMA)


def strop(studnia=False, x0=-L, x1=L):
    """Biały strop między pierścieniami: kasetony wzdłuż toru i ciągłe lampy, które prowadzą wzrok do wylotu."""
    y0 = -430 if studnia else -1000
    pudlo(x0, x1, y0, 1000, 800, 846, b.BIEL_C)
    for y in ((-300, 300) if studnia else (-640, -300, 300, 640)):
        pudlo(x0, x1, y - 46, y + 46, 760, 800, b.BIEL); pudlo(x0, x1, y - 13, y + 13, 754, 760, b.BIALE)
        for q in (-1, 1): pasek(x0, x1, y + q * 50, 756, 7, 44, b.MOSIADZ)
    for y in ((-120, 0, 120, 470, 860) if studnia else (-860, -470, -120, 0, 120, 470, 860)): pudlo(x0, x1, y - 20, y + 20, 772, 800, b.BIEL)
    for y, r, m in ((-190, 13, b.MOSIADZ), (190, 13, b.MOSIADZ), (60, 9, b.BIEL)): rura_x(y, 778, r, x0, x1, m, 8)
    for i in range(8):
        x = -L + (i + .5) * 236.5
        if not x0 < x < x1 or min(abs(x - q) for q in XP) < 130: continue
        pudlo(x - 10, x + 10, y0, 1000, 786, 800, b.KOSC)


def nawa(strona, studnia=False, x0=-L, x1=L):
    """Nawa boczna: strop z ciepłą lampą i ściana z galeriami. Od kosmosu rozdzielnia, od planety galerie miejskie."""
    s = strona
    if not studnia:
        graniastoslup([(s * 1000, 800), (s * 1000, 846), (s * 2620, 846), (s * 2620, 640), (s * 2300, 640), (s * 1900, 720), (s * 1500, 760)], x0, x1, b.BIEL_C)
        for y, z in ((1330, 750), (1770, 712)): pudlo(x0, x1, *sorted((s * (y - 34), s * (y + 34))), z, z + 40, b.BIEL); pudlo(x0, x1, *sorted((s * (y - 12), s * (y + 12))), z - 5, z, b.LISTWA if y > 1500 else b.BIALE)
    if s > 0:
        for z in (330, 480):                                                                   # galerie rozdzielni nad szynami prądowymi
            pudlo(x0, x1, 2250, 2336, z - 8, z, b.GRAFIT); barierka(x0, x1, 2252, z, krok=48); pudlo(x0, x1, 2326, 2334, z + 12, z + 70, b.OKNA); pudlo(x0, x1, 2322, 2336, z + 74, z + 92, b.BIEL)
            pudlo(x0, x1, 2256, 2262, z - 13, z - 8, b.LISTWA)
        graniastoslup([(2334, 250), (2334, 700), (2620, 700), (2620, 250)], x0, x1, b.POPIEL)
        for i in range(8):
            x = -L + (i + .5) * 236.5
            if not x0 < x < x1: continue
            graniastoslup([(2240, 640), (2240, 600), (2336, 252), (2350, 252), (2350, 640)], x - 12, x + 12, b.BIEL); rura([(x + 40, 2318, 250), (x + 40, 2318, 640)], 12, b.MIEDZ if i % 2 else b.BIEL, 8)
    elif not studnia:
        graniastoslup([(-1880, -330), (-1880, -300), (-2060, -190), (-2130, 40), (-2130, 640), (-2300, 640), (-2300, -330)], x0, x1, b.BIEL)
        for z in (-60, 130, 320, 510):
            pudlo(x0, x1, -2136, -2128, z, z + 92, b.OKNA); pudlo(x0, x1, -2176, -2128, z - 14, z - 4, b.BIEL); pudlo(x0, x1, -2168, -2162, z - 18, z - 14, b.LISTWA) if z > 0 else None
            pudlo(x0, x1, -2130, -2084, z - 12, z - 5, b.GRAFIT); barierka(x0, x1, -2086, z - 5, krok=48); pudlo(x0, x1, -2092, -2086, z - 16, z - 12, b.LISTWA)
        for i in range(8):
            x = -L + (i + .5) * 236.5
            if x0 < x < x1: graniastoslup([(-2070, 640), (-2084, -150), (-2136, -150), (-2136, 640)], x - 9, x + 9, b.KOSC)
        rura_x(-1990, -140, 26, x0, x1, b.BIEL, 12)


def wnetrze(studnia):
    """Tor w tunelu: ten sam przekrój szyn co na zewnątrz, pod nim posadzka techniczna."""
    tor.stojan(True); tor.pas_boczny(-1); tor.pas_boczny(1); tor.kriostat(96, True); tor.rozdzielnia(dach=False)
    pudlo(-L, L, -2300, 2300, -700, -672, w.slab)
    for y in (-560, -900): pudlo(-L, L, y - 26, y + 26, -672, -640, b.POPIEL); pudlo(-L, L, y - 5, y + 5, -640, -634, b.BIALE)
    for y, r, m in ((-660, 22, b.BIEL), (-720, 14, b.MOSIADZ), (-770, 22, b.BIEL), (-1090, 40, b.BIEL)): rura_x(y, -672 + r + 12, r, -L, L, m, 12)
    for x, y, k in ((-700, -830, 0), (-655, -830, 1), (-250, -1000, 0), (150, -830, 1), (610, -1000, 0), (655, -1000, 0)):      # droga techniczna: ciągniki i zasobniki
        w.block(x, y, -668, 38, 20, 15, b.BIEL if k == 0 else b.MOSIADZ, 3, 2); pudlo(x + 10, x + 17, y - 9, y + 9, -660, -654, b.OKNA); pudlo(x - 20, x - 19, y - 8, y + 8, -662, -659, b.CZERWONE); pudlo(x + 19, x + 20, y - 8, y + 8, -662, -659, b.BIALE)
    for i in range(8):
        x = -L + (i + .5) * 236.5; pudlo(x - 8, x + 8, -1140, -480, -672, -664, b.TYTAN)
        w.block(x, -1550, -672, 70, 300, 282, b.POPIEL, 18, 0)


def drzewo(x, y, z, h):
    toczone((x, y, z), (0, 0, 1), [(0, h * .10), (h * .22, h * .34), (h * .55, h * .40), (h, h * .10)], w.foliage, 5)


K = 906.0                                              # studnia kończy się 40 m przed stykiem: tam stoi rama o zwykłym przekroju


def tarasy():
    """Studnia: poziomy miasta schodzą tarasami do tunelu. Każdy ma okna, balustradę, ogród i ciepłe światło pod okapem; nad nimi świetlik."""
    los = random.Random(12); dna = (-672, -560, -450, -345, -245, -140, -20, 85, 190, 300, 420, 525, 630, 735)
    for i, z in enumerate(dna[:-1]):
        H = dna[i + 1] - z; gl = (0, 60, 30, 95, 70, 160, 60, 110, 190, 120, 170, 240, 200)[i]; y = -2070 - 34 * i - gl * .55; tyl = -2890
        szeroki = gl > 85
        pudlo(-K, K, tyl, y, z - 11, z, b.BIEL); pudlo(-K, K, y - 4, y + 3, z - 14, z + 5, b.KOSC); pudlo(-K, K, y - 13, y - 6, z - 15, z - 11, b.CIEPLE)
        cof = y - (78 if szeroki else 30); pudlo(-K, K, tyl, cof, z, z + H - 11, b.OKNA)
        for j in range(6):
            x = -K + (j + .5) * 302 + (30 if i % 2 else -30)
            pudlo(x - 7, x + 7, cof - 6, cof + 14, z, z + H - 11, b.BIEL)
            if j % 3 == i % 3: pudlo(x + 30, x + 116, cof - 4, cof + 10, z, z + H - 11, b.KOSC); pudlo(x + 38, x + 108, cof + 9, cof + 11, z + 14, z + H - 28, w.szklo_ogrodu)
        if szeroki:                                                                                       # ogród na tarasie
            pudlo(-K, K, cof + 16, y - 14, z, z + 3, w.lawn); pudlo(-K, K, cof + 16, cof + 26, z, z + 4, w.slab)
            for _ in range(10): drzewo(los.uniform(-890, 890), los.uniform(cof + 32, y - 18), z + 2, los.uniform(17, 34))
        else: barierka(-K, K, y - 3, z, krok=151)
    for x in (-640, 120, 700):                                                                              # przeszklone szyby wind
        toczone((x, -2052, -672), (0, 0, 1), [(0, 20), (1410, 20)], b.OKNA, 10)
        for z in dna[::2]: pudlo(x - 24, x + 24, -2076, -2028, z - 12, z - 3, b.MOSIADZ)
    for x, z in ((-300, 420), (430, 85)):                                                                   # tarasy widokowe wysunięte nad tor
        w.block(x, -2030, z - 16, 300, 150, 12, b.BIEL, 40, 0); w.block(x, -2030, z - 4, 286, 136, 2, w.slab, 36, 0); pudlo(x - 110, x + 110, -1968, -1964, z - 2, z + 7, b.STAL); pudlo(x - 100, x + 100, -1990, -1980, z - 20, z - 16, b.CIEPLE)
    pudlo(-K, K, -2890, -470, 840, 848, w.strip)                                                             # świetlik: ciepłe światło z poziomów wyżej
    for y in range(-2840, -480, 118): pudlo(-K, K, y - 30, y + 30, 800, 840, b.BIEL)
    for i in range(8): x = -L + (i + .5) * 236.5; pudlo(x - 12, x + 12, -2890, -470, 782, 840, b.KOSC)
    pudlo(-K, K, -480, -430, 760, 846, b.BIEL)


def segment(studnia=False):
    wnetrze(studnia); nawa(1)
    if studnia:
        strop(True, -906.0, 906.0); tarasy()
        for x0, x1 in ((-L, -906.0), (906.0, L)): strop(False, x0, x1); nawa(-1, False, x0, x1)
        for s in (-1, 1):                                                                # czoła ram: piętra okien zamiast gładkiej ściany
            for i in range(9): z = -262 + i * 98; pudlo(*sorted((s * 906, s * 902)), -2296, -2150, z, z + 62, b.OKNA); pudlo(*sorted((s * 906, s * 898)), -2300, -2136, z - 12, z - 5, b.KOSC)
    else: strop(); nawa(-1)
    for x in XP: pierscien(x, studnia)
    return czesc('Akcelerator · segment tunelu' + (' ze studnią' if studnia else ''), 'tunel')


def boczny(strona):
    """Nawa boczna bez pasa głównego: pod rampą i dalej pod miastem, gdzie okręt jest już w kanale. Te same słupy, uzwojenia i galerie co w tunelu,
    środek (|Y| < 1000) zostaje pusty na wznoszącą się rampę."""
    s = strona; tor.pas_boczny(s); nawa(s)
    if s > 0: tor.rozdzielnia(dach=False); tor.kriostat(96, True)
    else: rura_x(-1090, -620, 40, -L, L, b.BIEL_G, 14)
    pudlo(-L, L, *sorted((s * 1006, s * 2300)), -700, -672, w.slab); pudlo(-L, L, *sorted((s * 1004, s * 1030)), -700, -640, b.BIEL); pudlo(-L, L, *sorted((s * 1008, s * 1016)), -640, -634, b.BIALE)
    for i in range(4): x = -L + (i + .5) * 473; w.block(x, s * 1550, -672, 90, 300, 282, b.POPIEL, 18, 0)
    t0, t1 = _t(1040, -420), _t(1020, 708)
    if s < 0: t0, t1 = 1 - t1, 1 - t0
    a, c, n = UZW[0] if s > 0 else UZW[3]; h = HX
    for x in XP:
        with b.przesun(x):
            R.bryla(t0, t1, 0, 1, -h * .70, h * .70, b.TYTAN, 8, 0)
            for q in (-1, 1): R.bryla(t0, t1, (0, 5), (0, 12), q * h * .70, q * h * .745, b.CIEPLE, 8, 0)
            R.bryla(a - .003, c + .003, (0, -6), (1, 4), -h * .84, h * .84, b.CZERN, None, 0); R.uzwojenie(a, c, n, h * .84, 6, 4, 24, b.MIEDZ, wyp=.80, nr=2, prof=b.LEKKI)
            for t in (a - .004, c + .004): R.zwoj(t, h * .88, 8, 6, 16, 26, b.BIEL, nr=2, prof=b.LEKKI)
            for u0, u1 in ((min(t0, t1), a - .008), (c + .008, max(t0, t1))): R.bryla(u0, u1, .16, (1, -1), -h, h, b.BIEL, None, 9)
            pudlo(-h, h, *sorted((s * 1012, s * 1246)), 690, 800, b.BIEL); pudlo(-h * .9, h * .9, *sorted((s * 1016, s * 1200)), -672, -430, b.POPIEL)
    return czesc('Akcelerator · nawa boczna ' + ('planety' if s < 0 else 'kosmosu'), 'rampa')
