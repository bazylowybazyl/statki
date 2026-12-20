"""Dno od grodzi napędowej po końce ostrogów pancernika Marsa."""

from pancerz import WR, przekroj, BURTY, SPOD, warstwa, zmniejsz
from stocznia import grupa, wyciagnij, box, plyta, prostokat, cyl, belka


ROZWIDLENIE = 2210
WREGI = sorted({p[0] for p in WR} | {920, ROZWIDLENIE})


def _dno(x, y):
    """Rant, zewnętrzna połać, łagodniejszy skos i płaskie łoże stępki."""
    w = przekroj(x)[0]
    r = abs(y)
    if r >= w-16:
        return -77
    poziom = min(1., (x-810)/110)
    bok = -89 - 14*poziom
    if r >= w-84:
        return -77 + (bok+77)*(w-16-r)/68
    kil = -97 - poziom*31 + max(0, x-2020)*.05
    return kil + (bok-kil)*max(0., r-115)/(w-199)


def _poszycie(s, k):
    grupa(SPOD, 'Poszycie denne • ' + k)
    for i, (x0, x1) in enumerate(zip(WREGI, WREGI[1:])):
        # W punkcie rozwidlenia odcina się wyłącznie pas przy osi.
        def obrys(x):
            w, _, _, e = przekroj(x)
            return (e if x0 >= ROZWIDLENIE else 0, 115, w-84, w-16, w)

        for j in range(4):
            def pole(a, b):
                aa, ab = obrys(a)[j:j+2]
                ba, bb = obrys(b)[j:j+2]
                return [(a,s*aa), (b,s*ba), (b,s*bb), (a,s*ab)]

            xy = pole(x0, x1)
            wyciagnij([(x,y,_dno(x,y)+3.6) for x,y in xy],
                      [(x,y,-64) for x,y in xy], 'grafit', .55)
            # Styki są przesunięte między rzędami po obu stronach załamania.
            n = max(1, round((x1-x0)/(148, 127, 105, 154)[j]))
            granice = [x0] + [x0 + (x1-x0)*(t + (.16 if j%2 else -.13))/n
                               for t in range(1, n)] + [x1]
            for h, (a, b) in enumerate(zip(granice, granice[1:])):
                paleta = ('szary', 'pancerz', 'szary', 'jasny', 'szary', 'pancerz')
                mat = 'tytan' if j == 3 else paleta[(i+h+3*j)%len(paleta)]
                p = zmniejsz(pole(a, b), 1.12 if j != 3 else .65)
                warstwa(p, _dno, -.6 if j == 3 else 0, 5.5, mat, .75)
                if b-a < 65 or j == 0:
                    continue
                for x in (a+10, b-10):
                    y = s*(obrys(x)[j+1]-7)
                    warstwa(prostokat(x, y, 4.5, 3.2, .5), _dno, -1.35, 1, 'stal', .15)
                    warstwa(prostokat(x, y, 2.5, 1.5), _dno, -1.8, -1, 'nikiel', .08)


def _detale(s, k):
    grupa(SPOD, 'Klapy i chłodnice • ' + k)

    def blacha(x, y, dx, dy, d, h, m, c=2):
        warstwa(prostokat(x, s*y, dx, dy, c), _dno, -d-h, -d+.65, m, .32)

    for x, y, dx, dy in ((972, 188, 58, 76), (1083, 244, 78, 64),
                          (1341, 202, 97, 52), (1524, 239, 123, 80),
                          (1699, 187, 98, 76), (1921, 172, 87, 67),
                          (2085, 151, 92, 40), (2301, 100, 96, 22)):
        c = min(dx, dy)*.14
        blacha(x, y, dx, dy, 0, 2.7, 'grafit', c)
        blacha(x, y, dx-4, dy-4, 2.5, 2.5, 'pancerz', c-.85)
        blacha(x, y, dx-9, dy-9, 4.6, 1.55, 'szary', c-1.8)
        for t in (-1, 1):
            blacha(x+dx*.33*t, y-dy*.27, 6, 5, 5.7, 2, 'tytan', 1)
        blacha(x, y+dy*.2, dx*.28, 2.2, 6, .9, 'ciemny', .5)

    for x, y, n in ((1148, 166, 9), (1257, 166, 9), (1423, 166, 7),
                    (1485, 354, 10), (1744, 331, 6), (1991, 269, 5)):
        blacha(x, y, 9*n+12, 41, 0, 2.25, 'tytan', 6)
        blacha(x, y, 9*n+6, 35, 2, 1.8, 'szew', 4)
        for i in range(n):
            blacha(x+9*(i-(n-1)/2), y, 5.2, 30, 3.5, 3.5, 'ciemny', 1)
    for x, y in ((1034, 355), (1330, 282), (1572, 287), (1872, 291), (2350, 180)):
        blacha(x, y, 31, 7, 0, 1.8, 'wnetrze')
        for i in (-2, -1, 0, 1, 2):
            blacha(x+5.5*i, y, 3.4, 3, 1.6, 1, 'led' if x in (1330,1572) else 'bialy', .4)


def _stepka():
    grupa(SPOD, 'Stępka • belka i prowadnice')
    # Kliny na końcach wsuwają się w poszycie przy tylnej grodzi
    # i przed otwarciem rowu dziobowego.
    profil = [(821,-95), (2186,-95), (2186,-119), (2070,-143),
              (1675,-149), (1590,-164), (1030,-164), (920,-137)]
    wyciagnij([(x,-61,z) for x,z in profil], [(x,61,z) for x,z in profil], 'grafit', 1.6)
    for s, _ in BURTY:
        box(1476, s*79, -126, 1112, 36, 12, 'wnetrze', 1, 5)
        for y, r, mat in ((70, 4.5, 'tytan'), (83, 3, 'rdza')):
            belka((916,s*y,-134), (2040,s*y,-134), r, mat, 12)
            for x in (942, 983, 1092, 1141, 1285, 1370, 1491, 1668, 1710, 1877, 1959, 2028):
                cyl(x,s*y,-134,r+1.6,6,'stal',12,'X',.4)
        for x in (925, 1045, 1184, 1341, 1520, 1652, 1786, 1900, 2031):
            box(x, s*81, -132, 16, 49, 18, 'pancerz', .88, 3)
            box(x, s*79, -141, 11, 33, 3.7, 'tytan', .5, 2)
        for a,b in ((966,1021), (1070,1166), (1220,1292), (1422,1494),
                    (1540,1614), (1735,1772), (1820,1860), (1931,2001)):
            box((a+b)/2, s*101, -130, b-a, 24, 13, 'ciemny', .65, 4)
            box((a+b)/2, s*101, -137, b-a-4, 19, 3.2, 'szary', .46, 3)
        for x in (1711, 1819, 1927, 2035):
            box(x, s*28, -146, 104, 51, 11, 'pancerz', .79, 5)
            box(x, s*28, -152, 88, 40, 4.5, 'szary', .56, 4)
            box(x-22, s*28, -154, 26, 4, 2.6, 'tytan', .28)


def _maszynownia():
    grupa(SPOD, 'Maszynownia • osłony i kołnierze')
    plyta(prostokat(1310,0,585,113,19), -167, -138, 'ciemny', 1.7,
          prostokat(1310,0,677,129,28))
    for x, dx in ((1078, 107), (1205, 140), (1418, 101), (1533, 121)):
        box(x, 0, -166, dx, 103, 10, 'pancerz', .82, 6)
        for s in (-1, 1):
            box(x, s*25, -171.4, dx-6, 46, 4, 'szary', .55, 4)
            for t in (-1, 1):
                box(x+t*(dx/2-13), s*25, -173, 7, 20, 2.2, 'tytan', .3, 1)
            if x in (1078, 1418):
                box(x, s*25, -173, 53, 26, 2.65, 'szew', .4, 3)
                for i in range(6):
                    box(x+(i-2.5)*7.5, s*25, -174, 4.2, 22, 3, 'ciemny', .34)
    # Centralny właz kołnierzowy ma dwa rygle i osiem śrub mocujących.
    for z, r, m in ((-167, 44, 'stal'), (-169.5, 40, 'tytan'), (-172, 35, 'grafit'),
                    (-174, 27, 'szary')):
        cyl(1321,0,z,r,3.8,m,24,b=.46)
    box(1321,0,-175.8,44,4,1.9,'stal',.24)
    for y in (-10,10):
        box(1321,y,-175.7,15,4,2.1,'tytan',.35,1)
    for u,v in ((0,37), (26,26), (37,0), (26,-26)):
        for s in (-1,1):
            cyl(1321+s*u,s*v,-171.3,1.9,1.9,'nikiel',6,b=.18)


def zbuduj():
    for s, k in BURTY:
        _poszycie(s, k)
        _detale(s, k)
    _stepka()
    _maszynownia()
