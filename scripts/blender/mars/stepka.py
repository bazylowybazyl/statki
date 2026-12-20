"""Spód Marsa. Głębokość rośnie w dół od płaszczyzny pokładu."""

import sluza

from kadlub import LINIA, KIL, PRZOD, boki, lustro
from stocznia import grupa, box, plyta, cyl, belka, szczelina, prostokat


def _klapa(x, y, d, dx, dy, mat='szary'):
    """Pokrywa serwisowa z dwiema klamrami."""
    c = min(dx, dy)*.14
    box(x, y, -d-.7, dx, dy, 2.8, 'grafit', .55, c)
    box(x, y, -d-2.1, dx-4, dy-4, 3.4, 'tytan', .5, c-.8)
    box(x, y, -d-3.8, dx-8, dy-8, 2.6, mat, .5, c-1.6)
    for s in (-1, 1):
        x1 = x+s*(dx/2-9)
        box(x1, y+dy*.23, -d-5.3, 5, 6, 1.6, 'stal', .25, 1)
        box(x1, y-dy*.31, -d-5, 5.5, 2.2, 1.7, 'nikiel', .22)
    box(x, y+dy*.23, -d-5.2, dx*.22, 2.5, .9, 'pancerz', .11)


def _zaluzje(x, y, d, dx, dy, n):
    box(x, y, -d-.6, dx, dy, 2.5, 'tytan', .5, 5)
    box(x, y, -d-2, dx-5, dy-6, 1.65, 'szew', .4, 3)
    krok = (dx-10)/n
    for i in range(n):
        box(x+(i-(n-1)/2)*krok, y, -d-3.5, krok*.62, dy-8, 3.8, 'ciemny', .58, 1)


def _lampy(x, y, d, m='led'):
    box(x, y, -d-.6, 32, 6, 2.1, 'wnetrze', .35, 1.7)
    for i in (-12, -6, 0, 6, 12):
        box(x+i, y, -d-1.85, 3.6, 2.4, 1, m, .14)


def _burta(x):
    for (a, v), (b, w) in zip(LINIA, LINIA[1:]):
        if a <= x <= b:
            return v + (x-a)/(b-a)*(w-v) - 39
    raise ValueError(f'Płyta poza kadłubem przy x={x}')


def _powloka(s, i, przod):
    # Przesunięte styki w trzech pasach poszycia. Uskoki wynikają ze zwężania
    # się kadłuba. Płaszcz wokół wnęki maszynowej biegnie wzdłuż stępki.
    podzial = (
        (567, 665, 847, 1000, 1140, 1306, 1410, 1563, 1640, 1780, 1930, 2120, 2208, 2390),
        (567, 665, 755, 918, 1000, 1140, 1218, 1374, 1491, 1640, 1780, 1930, 2058,
         2120, 2208, 2317, 2390),
        (567, 665, 819, 930, 1000, 1140, 1196, 1330, 1400, 1539, 1640, 1780, 1840,
         1930, 2022, 2120, 2208, 2331, 2390)
    )[i]
    d = (132, 127, 123)[i]

    def y(x, j):
        w = _burta(x)
        t = 98 - max(0, x-2120)*.112
        return (t, t+(w-t)*.36, t+(w-t)*.73, w-1)[j]

    def kontur(a, b, margines):
        return [(x, s*(y(x, j)+off)) for x, j, off in
                ((a+margines,i,margines), (b-margines,i,margines),
                 (b-margines,i+1,-margines), (a+margines,i+1,-margines))]

    for j, (a, b) in enumerate(zip(podzial, podzial[1:])):
        if (a < 2110 and b > 1850) != przod:
            continue
        mat = ('szary', 'pancerz', 'szary', 'jasny', 'szary', 'pancerz')[(2*i+j) % 6]
        plyta(kontur(a, b, 2.85), -d+1.85, -116, 'ciemny', .74, kontur(a, b, .5))
        plyta(kontur(a, b, 3.65), -d, -d+3, mat, .63, kontur(a, b, 2.45))
        if i == 2 and b-a > 105:
            for x in (a+12, b-12):
                cyl(x, s*(y(x, 3)-11), -d-.3, 2.1, 1.2, 'tytan', 8, b=.16)
        if i == 1 and j in (2, 6, 9, 12):
            _lampy(b-29, s*(y(b-29, 2)-11), d, 'bialy' if j == 6 else 'led')


def _kanal(s, k):
    grupa(KIL, 'Przewody wzdłuż stępki ' + k)
    # Przęsła spinają dwie rury chłodziwa z podłużnicą.
    box(1343, 86*s, -119, 1524, 24, 6, 'wnetrze', .7, 5)
    for y, r, mat in ((81, 3.7, 'tytan'), (90, 2.3, 'rdza')):
        belka((591, y*s, -125), (2101, y*s, -125), r, mat, 10)
        for x in (612, 686, 717, 980, 1012, 1128, 1241, 1379, 1400, 1634, 1791, 1815, 2085):
            cyl(x, y*s, -125, r+1.3, 5, 'stal', 10, 'X', .42)
    for x in (595, 693, 850, 998, 1140, 1249, 1390, 1647, 1801, 2098):
        box(x, 85*s, -125.25, 11, 34, 15, 'pancerz', 1.15, 2)
        box(x, 85*s, -133.2, 7, 28, 2.8, 'tytan', .41, 1)
    for x, dl in ((775, 112), (1070, 97), (1315, 94), (1493, 167), (1726, 103)):
        box(x, 85*s, -127.3, dl, 26, 14.4, 'ciemny', 1.1, 4)
        box(x, 85*s, -134, dl-4, 24, 4.5, 'szary', .75, 4)
        if x == 1315:
            _lampy(x, 85*s, 136.25)
    # Kanał zwęża się razem z dziobem, w szczelinie między osłonami
    # widać przewód i jego oprawy.
    belka((2100, 85*s, -125), (2387, 55*s, -125), 3.5, 'tytan', 10)
    for a, b in ((2106, 2233), (2272, 2388)):
        ya, yb = (85-.103*(x-2100) for x in (a, b))
        plyta([(a,s*(ya-9)), (b,s*(yb-9)), (b,s*(yb+9)), (a,s*(ya+9))],
              -132.4, -117, 'ciemny', .8)
        plyta([(a+4,s*(ya-7)), (b-4,s*(yb-7)), (b-4,s*(yb+7)), (a+4,s*(ya+7))],
              -134.8, -131.7, 'szary', .7)
        box(a+8, ya*s, -134.8, 3.4, 10, 2, 'tytan', .4)
    grupa(PRZOD, 'Pokrywa przewodów pod pasami ' + k)
    box(1950, 85*s, -127.9, 248, 26, 15, 'pancerz', 1.2, 4)
    for x in (1888, 2012):
        box(x, 85*s, -135, 120, 23, 4.2, 'szary', .43, 3)


def _kasety(s, k):
    grupa(KIL, 'Dolne włazy i upusty ' + k)
    _klapa(772, 123*s, 132, 82, 37, 'pancerz')
    _zaluzje(914, 122*s, 132, 85, 33, 7)
    _klapa(834, 168*s, 127, 126, 35)
    _lampy(930, 213*s, 123)
    _klapa(1180, 214*s, 127, 47, 57, 'pancerz')
    _klapa(1460, 133*s, 132, 73, 52)
    _klapa(1580, 133*s, 132, 77, 52, 'pancerz')
    _klapa(1543, 218*s, 127, 72, 59)
    _zaluzje(1492, 287*s, 123, 80, 31, 8)
    _klapa(1713, 127*s, 132, 83, 39)
    _zaluzje(2163, 107*s, 132, 55, 22, 5)
    _lampy(2273, 95*s, 132)
    # Przeciwwaga opaski śródokręcia, za nią cztery podłużne wloty.
    box(1398, 210*s, -125.5, 19, 215, 15.9, 'grafit', 1.4, 4)
    box(1398, 211*s, -132.4, 13, 209, 6.3, 'szary', .89, 3)
    for x in (1442, 1585):
        box(x, 287*s, -121.5, 47, 68, 11.6, 'ciemny', .9, 6)
        for dx in (-11, 11):
            box(x+dx, 291*s, -126.7, 19, 66, 6.1, 'pancerz', .92, 3)
            box(x+dx, 287*s, -130, 12, 45, 2.6, 'szary', .51, 1.8)
    box(1289, 217*s, -129, 128, 69, 7.5, 'tytan', 1, 8)
    box(1289, 217*s, -132.6, 119, 60, 3.9, 'wnetrze', .62, 5)
    for j in range(4):
        y = (195.25+14.5*j)*s
        box(1289, y, -135.6, 116, 8, 8, 'stal', 1.1, 3)
        box(1289, y, -139.6, 106, 6.1, 2.4, 'pancerz', .72, 2)
    for x in (1250, 1303):
        _klapa(x, 138*s, 132, 39, 48)


def _os():
    grupa(KIL, 'Stępka • przewiązki i blok rufowy')
    # Wypukła skrzynia główna o dwóch wysokościach. Przerwa na właz.
    plyta(lustro([(588, 38), (678, 67), (1648, 67), (1757, 49)]), -143, -116,
          'ciemny', 1.58, lustro([(565, 50), (671, 77), (1656, 77), (1776, 59)]))
    for x, dl, szer in ((632, 91, 77), (817, 270, 131), (1043, 174, 129),
                        (1226, 178, 126), (1355, 65, 128), (1602, 83, 130), (1695, 94, 98)):
        plyta(prostokat(x, 0, dl-11, szer-14, 11), -149.8, -141.5,
              'pancerz', .83, prostokat(x, 0, dl, szer, 13))
        for s in (-1, 1):
            box(x, s*(szer*.25-3), -149.8, dl-16, szer*.5-10, 4, 'szary', .75, 6)
    for x in (679, 954, 1134, 1319, 1392, 1557, 1645):
        box(x, 0, -146.8, 6.4, 128 if x != 679 else 86, 11.7, 'tytan', .76, 1)
    for s in (-1, 1):
        _zaluzje(859, 29*s, 151.8, 130, 35, 10)
        _klapa(742, 30*s, 151.8, 61, 43)
        _klapa(1045, 29*s, 151.8, 118, 42, 'pancerz')
        _lampy(1601, 29*s, 151.8)
    # Długi zwężający się odcinek pod bateriami.
    for dzial, nazwa, a, b, w, v, d in (
        (KIL, 'Załamanie', 1735, 1830, 58, 68, 141),
        (PRZOD, 'Pas', 1832, 2097, 68, 69, 141),
        (KIL, 'Klin', 2099, 2300, 69, 59, 139),
        (KIL, 'Stopa', 2302, 2390, 59, 45, 134)
    ):
        grupa(dzial, 'Stępka • ' + nazwa)
        plyta(lustro([(a+4,w-8), (b-4,v-8)]), -d, -114,
              'pancerz', 1.4, lustro([(a,w+9), (b,v+9)]))
        for s in (-1, 1):
            plyta([(a+7, s*1.6), (b-7, s*1.6), (b-7, s*(v-11)), (a+7, s*(w-11))],
                  -d-2.7, -d+1.1, 'szary', .64)
        if a == 2099:
            _klapa(2200, 0, d+2.7, 123, 63, 'pancerz')
        if a == 2302:
            _zaluzje(2346, 0, d+2.7, 62, 31, 6)


def _maszynownia():
    """Dolna cytadela. Wspólny punkt mocowania utrzymuje poziom obu galerii."""
    grupa(KIL, 'Stępka • maszynownia i galerie', (1038,0,-128))
    stopa = [(686,31),(753,78),(882,78),(933,103),(1225,103),(1347,76),(1390,45)]
    prog = [(739,26),(778,64),(902,64),(952,85),(1212,85),(1334,62),(1363,41)]
    cien = [(765,22),(798,54),(920,54),(958,76),(1209,76),(1328,54),(1350,35)]
    plyta(lustro(prog),-172,-128,'ciemny',1.8,lustro(stopa))
    plyta(lustro(prog),-177,-168,'tytan',1.05)
    plyta(lustro(cien),-197,-174,'wnetrze',1.6)
    plyta(lustro(cien),-204,-195,'pancerz',1.2,lustro(prog))
    plyta(lustro([(816,24),(866,46),(933,46),(977,58),(1189,58),(1260,42),(1305,26)]),
          -218,-201,'grafit',1.8,lustro(cien))
    for s,k in boki:
        # Krótki podwójny kanał wychodzący z komory i światła inspekcyjne.
        for y in (67,74):
            belka((756,s*y,-181),(903,s*y,-181),3,'tytan',10)
            belka((901,s*y,-181),(957,s*(y+18),-181),3,'tytan',10)
        for x in (777,860,898):
            box(x,67*s,-181,7,26,13,'pancerz',.75,2)
            box(x,72*s,-188,5,14,2,'tytan',.35)
        for x in (788,834,890,943,974,1070,1129,1194,1247,1291):
            y = 77 if 945<x<1200 else 57 if x<900 or x>1270 else 69
            box(x,s*y,-186,11,16,24,'pancerz',1.05,2)
            box(x,s*(y+9),-185,6,6,19,'tytan',.5)
        for d in (182,190):
            belka((947,79*s,-d),(1218,79*s,-d),2.95,'stal',12)
        for x in (1009,1160):
            box(x,80*s,-187,56,7,12,'grafit',.6,2)
            for i in range(-3,4):
                box(x+7*i,84*s,-186,4.5,2,2.4,'led' if i in (-3,3) else 'bialy',.15)
        # Rygiel na każdym załamaniu przechodzi przez szczelinę między osłonami.
        for x,dx,w in ((872,61,36),(936,58,40),(994,50,53),(1161,64,53),(1221,48,44)):
            box(x,s*(w/2+1),-218.5,dx,w-1,5.1,'pancerz',.72,4)
        _zaluzje(876,s*19,221,42,26,6)
        _klapa(1160,s*27,221,43,32)
        _lampy(995,s*34,221,'bialy')
        # Uskoki osłony przy osiach podłużnych, oświetlona wnęka pośrodku.
        box(1073,s*46,-219,114,26,8,'ciemny',1.4,6)
        box(1073,s*47,-224,108,19,6,'szary',.8,4)
        for x in (1032,1058,1084,1110):
            box(x,s*47,-227.6,4,16,2,'tytan',.4)
        belka((1010,s*23,-222),(1138,s*23,-222),4.6,'tytan',12)
        for i in range(7):
            x = 1021+17*i
            cyl(x,s*23,-222,5.3,4.5,'nikiel',12,'X',.28)
        # Stopa chłodnicy wchodzi w skośny pancerz, a kratka pozostaje pozioma.
        box(1101,s*123,-136,145,39,32,'grafit',1.4,8)
        _zaluzje(1101,s*123,152,132,27,12)
        for x in (1037,1166):
            box(x,s*123,-145,8,47,24,'tytan',.66,2)
    box(1073,0,-218,104,68,6,'szew',1,5)
    box(1073,0,-222,101,12,8,'grafit',.9,3)
    for x in (1034,1052,1070,1088,1106):
        box(x,0,-226,6,56,5,'pancerz',.6,1)
    # Klin pod bateriami wysuwa się poza poprzeczny pas dziobowy.
    grupa(PRZOD,'Stępka • osłony pod bateriami')
    plyta(lustro([(1612,28),(1680,52),(1810,52),(2101,29)]),-160,-134,
          'ciemny',1.25,lustro([(1572,41),(1656,68),(1836,68),(2180,41)]))
    for s in (-1,1):
        for a,b,w,v in [(1615,1677,25,48),(1679,1780,48,48),(1782,1865,48,43),
                        (1867,1998,43,33),(2000,2094,33,26)]:
            plyta([(a,2*s),(b,2*s),(b,v*s),(a,w*s)],-163,-159,'szary',.71)
        _klapa(1733,s*25,163,58,33,'pancerz')
        _lampy(1818,s*29,163)
        _zaluzje(2051,s*17,163,67,20,7)


def zbuduj():
    for s, k in boki:
        for przod in (False, True):
            grupa(PRZOD if przod else KIL, ('Pas dolny ' if przod else 'Płaszcz dolny ') + k)
            for i in range(3):
                _powloka(s, i, przod)
        _kanal(s, k)
        _kasety(s, k)
    _os()
    _maszynownia()
    sluza.zbuduj()
