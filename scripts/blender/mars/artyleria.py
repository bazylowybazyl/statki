"""Artyleria pokładowa, burtowa i działa osiowe marsjańskiego superokrętu."""

from math import cos, sin, tau

from stocznia import belka, box, bryla, cyl, grupa, kratka, luk, panel, plyta, prostokat


KOL = 'Artyleria'


def _pancerz(x, y, z, dx, dy, h, c, zw, mat='szary', przesun=0):
    """Ośmiokątny odlew z pochyloną ścianą czołową i mniejszą pokrywą."""
    dol = prostokat(x, y, dx, dy, c)
    gora = prostokat(x + przesun, y, dx-2*zw, dy-2*zw, c * .75)
    plyta(dol, z, z+h, mat, b=.55, gora=gora)


def _pierscien(p, nazwa, promien):
    x, y, z = p
    grupa(KOL, 'Barbeta • ' + nazwa, p)
    r = promien
    cyl(x, y, z+1, r, 4, 'ciemny', 64, b=.55)
    cyl(x, y, z+5, r-.5, 6, 'pancerz', 64, b=.4, r2=r-3)
    cyl(x, y, z+8, r-2.8, 1, 'nikiel', 64, b=.15)
    cyl(x, y, z+9.4, r-5, 2.8, 'szew', 64)
    for i in range(24):
        kat = i * tau / 24
        cyl(x+(r-4)*cos(kat), y+(r-4)*sin(kat), z+8.55, .66, .35, 'stal', 6, b=.05)
    grupa(KOL, nazwa, (x, y, z+10))
    cyl(x, y, z+11.5, r-6, 3.4, 'tytan', 56, b=.4)


def _wylot(x, y, z, r):
    """Drążona korona wokół ciemnego przewodu lufy. X wskazuje sam wylot."""
    n = 20
    w, sciany = [], []
    for u, promien in ((-1.6, 1.12), (-.12, 1.12), (0, .98), (0, .72), (-1.6, .72)):
        for i in range(n):
            kat = i * tau/n
            w.append((x+u*r, y+cos(kat)*r*promien, z+sin(kat)*r*promien))
    for j in range(5):
        a, b = j*n, ((j+1) % 5)*n
        for i in range(n):
            k = (i+1) % n
            sciany.append((a+i, a+k, b+k, b+i))
    bryla(w, sciany, 'tytan', b=0)
    cyl(x-1.45*r, y, z, .8*r, .3*r, 'szew', n, 'X', b=0)


def _lufa(x0, x1, y, z, r):
    """Kołnierz oporopowrotnika, osłona termiczna, pierścienie i korona."""
    d = x1-x0
    cyl(x0+d*.5-.7*r, y, z, r, d-1.4*r, 'stal', 20, 'X', b=.1)
    cyl(x0+.12*d, y, z, 1.66*r, .24*d, 'grafit', 20, 'X', b=.2, r2=1.38*r)
    cyl(x0+.355*d, y, z, 1.2*r, .23*d, 'tytan', 20, 'X', b=.2)
    for t, promien, kolor in ((.08, 1.76, 'tytan'), (.24, 1.46, 'nikiel'),
                              (.44, 1.29, 'stal'), (.65, 1.08, 'tytan'),
                              (.81, 1.09, 'tytan')):
        cyl(x0+t*d, y, z, promien*r, .47*r, kolor, 20, 'X', b=.12)
    _wylot(x1, y, z, r)


def _glowna(p, burta):
    x, y, z = p
    _pierscien(p, 'Bateria główna ' + burta, 44)
    # Szeroko rozstawione działa są rozdzielone wysokim pancerzem centralnym.
    box(x, y, z+15.2, 73, 71, 6, 'grafit', b=1, c=14)
    _pancerz(x-1, y, z+17, 72, 46, 13, 9, 3, 'pancerz', -1)
    _pancerz(x-3, y, z+29.5, 65, 36, 9, 8, 4, 'szary', -3)
    box(x-6, y, z+38.8, 53, 26, 1.6, 'jasny', b=.4, c=5)
    luk(x-14, y, z+39.6, 17, 18)
    kratka(x+9, y, z+39.6, 14, 14, 5)
    for s in (-1, 1):
        v = y+20*s
        # Kołyski dział i boczne osłony czopów.
        cyl(x+27, v, z+23, 9, 15, 'wnetrze', 28, 'Y')
        cyl(x+24, y+28*s, z+23, 6, 9, 'tytan', 24, 'Y')
        _lufa(x+30, x+98, v, z+23, 3.45)
        u = y+31*s
        box(x-1, u, z+19, 76, 17, 8, 'ciemny', c=5)
        _pancerz(x-2, u, z+22, 75, 17, 10, 5, 2.6, 'szary', -2)
        box(x-5, u, z+32, 29, 10, 1.2, 'pancerz', b=.35, c=2)
        for dx in (-30, 16):
            box(x+dx, u, z+32, 10, 11, 1.3, 'jasny', b=.4, c=2)
        box(x-3, y+39.5*s, z+20, 28, 1.4, 3, 'tytan', b=.3)
        box(x-8, y+40.2*s, z+20, 9, .4, 1.6, 'szew', b=.14)
        box(x-9, y+40.4*s, z+20, 5, .2, .75, 'led', b=.06)
        # Zamek i kratki w tylnej ścianie.
        box(x-36, v, z+23, 9, 14, 13, 'grafit', c=3)
        for h in (20, 23, 26):
            box(x-40.5, v, z+h, 1.6, 9, 1.2, 'tytan', b=.2)


def _srodkowa(p):
    x, y, z = p
    _pierscien(p, 'Bateria osiowa', 37)
    box(x-2, y, z+15, 58, 53, 6, 'ciemny', c=10)
    _pancerz(x-4, y, z+17, 50, 49, 17, 9, 5, 'pancerz', -2)
    box(x-6, y, z+34, 39, 38, 2, 'szary', c=6)
    panel(x-14, y, z+35, 15, 23, 'jasny', 1.4, 2)
    for s in (-1, 1):
        v = y+11*s
        box(x+13, v, z+27, 21, 17, 16, 'grafit', c=4)
        _lufa(x+20, x+66, v, z+28, 2.6)
        box(x+19, v, z+35, 27, 9, 2, 'tytan', c=3)
        cyl(x-2, y+22*s, z+22, 14, 11, 'grafit', 28, 'Y')
        cyl(x-2, y+28*s, z+22, 10.5, 2.5, 'tytan', 28, 'Y')
        cyl(x-2, y+29*s, z+22, 8, 2.2, 'ciemny', 24, 'Y')
        cyl(x-2, y+30*s, z+22, 4, 1.5, 'stal', 12, 'Y')
        for dx in (5, 12):
            box(x+dx, v, z+36, 2, 10, 1.1, 'nikiel', b=.2)


def _iglica(x, y, z, h, kolor):
    cyl(x, y, z+1, 4, 3, 'grafit', 16)
    cyl(x, y, z+4, 3, 5, 'tytan', 16, r2=2.2)
    cyl(x, y, z+.32*h, 1.8, .64*h, 'stal', 12, r2=1)
    cyl(x, y, z+.64*h, 1.35, 1.7, 'nikiel', 12, b=.1)
    cyl(x, y, z+.82*h, .74, .36*h, 'tytan', 12, b=.08, r2=.47)
    cyl(x, y, z+h, .86, 1.6, kolor, 12, b=.2)


def _wieza_dalmierza(p, burta, znak):
    x, y, z = p
    grupa(KOL, 'Łożysko dalmierza ' + burta, p)
    box(x, y, z+1, 108, 76, 5, 'ciemny', c=13)
    _pancerz(x, y, z+2, 102, 75, 15, 14, 6, 'pancerz')
    for s in (-1, 1):
        box(x, y+s*34, z+9, 47, 3, 5, 'grafit', c=1)
        for u in (-15, 0, 15):
            box(x+u, y+s*35.5, z+9, 10, 1, 1.5, 'szklo', b=.16)
    z += 14
    cyl(x, y, z+4, 37, 4, 'tytan', 48)
    cyl(x, y, z+6, 34, 3, 'szew', 48)
    grupa(KOL, 'Mostek artyleryjski ' + burta, (x, y, z+7))
    # Dwa skośne ramiona, przestrzeń między nimi zamyka poprzeczna płyta rufowa.
    box(x-10, y, z+10, 104, 60, 6, 'grafit', c=9)
    _pancerz(x-63, y, z+7, 17, 81, 19, 4, 2, 'pancerz', -1)
    box(x-64, y, z+26, 10, 65, 1.2, 'szary', b=.3, c=2)
    for s in (-1, 1):
        kontur = [(-61, 20), (49, 15), (74, 16), (74, 25), (67, 31),
                  (32, 32), (23, 42), (-25, 42), (-35, 35), (-61, 34)]
        plyta([(x+u, y+s*v) for u, v in kontur], z+8, z+15, 'pancerz', b=.8)
        box(x-45, y+28*s, z+15, 22, 10, 2, 'szary', c=2)
        panel(x-12, y+33*s, z+15, 31, 14, 'szary', 1.4, 2)
        box(x+48, y+23*s, z+15, 44, 13, 2, 'jasny', c=4)
        box(x+61, y+21*s, z+17, 18, 8, 3, 'grafit', c=2)
        box(x+67, y+21*s, z+18, 4, 8, 3, 'tytan', c=1)
        # Teleskopy dalmierza w zagłębieniu między ramionami.
        cyl(x+42, y+s*10, z+16, 3.2, 48, 'stal', 16, 'X')
        cyl(x+62, y+s*10, z+16, 3.8, 10, 'tytan', 16, 'X')
        cyl(x+67, y+s*10, z+16, 2.8, 1, 'szklo', 16, 'X', b=.1)
        box(x-66, y+40*s, z+18, 9, 3, 11, 'grafit', b=.3)
    _pancerz(x-5, y, z+13, 66, 53, 12, 8, 5, 'szary')
    box(x-7, y, z+25, 50, 39, 3, 'szklo', c=6)
    box(x-7, y, z+27, 55, 42, 2.6, 'jasny', c=6)
    panel(x+7, y, z+28.3, 18, 32, 'szary', 1.2, 3)
    kratka(x+7, y+6*znak, z+29.5, 11, 12, 4)
    for dy in (-9, 9):
        box(x-19, y+dy, z+28.8, 19, 15, 2, 'pancerz', c=3)
    # Charakterystyczne różne wysokości masztów po obu stronach osi okrętu.
    _iglica(x-19, y+8*znak, z+29, 82 if znak == 1 else 30, 'bialy')
    _iglica(x-5, y-8*znak, z+29, 58 if znak == 1 else 17, 'led')


def _obrona(p, burta, znak):
    x, y, z = p
    grupa(KOL, 'Podstawa obrony ' + burta, p)
    cyl(x, y, z+1, 18, 4, 'tytan', 32, r2=16)
    cyl(x, y, z+4, 14, 3, 'szew', 32)
    grupa(KOL, 'Obrona punktowa ' + burta, (x, y, z+5))
    box(x-2, y, z+8, 28, 24, 6, 'grafit', c=6)
    _pancerz(x-6, y, z+10, 22, 24, 11, 5, 3, 'pancerz', 1)
    cyl(x+3, y, z+14, 7.5, 26, 'stal', 20, 'Y')
    box(x-6, y, z+21, 12, 14, 1.3, 'szary', b=.3, c=2)
    for s in (-1, 1):
        cyl(x+3, y+s*13, z+14, 5.2, 2, 'tytan', 16, 'Y')
        cyl(x+3, y+s*14, z+14, 2.5, 1, 'grafit', 12, 'Y', b=.1)
        box(x-6, y+s*11, z+15, 10, 4, 7, 'szary', b=.4, c=1)
        # Lufy obu stanowisk odchylone ku odpowiedniej burcie.
        def punkt(t):
            return (x+3+t, y+5*s+znak*.32*t, z+14+.2*t)
        belka(punkt(0), punkt(14), 3.1, 'grafit', 12, 2.4)
        belka(punkt(12), punkt(47), 1.55, 'tytan', 12, 1.05)
        belka(punkt(13), punkt(16), 2.25, 'nikiel', 12)
        belka(punkt(42), punkt(47), 1.35, 'stal', 12)


def _burtowa(p, burta, znak):
    x, y, z = p
    grupa(KOL, 'Wspornik baterii ' + burta, p)
    box(x, y-znak*12, z, 63, 24, 42, 'grafit', c=6)
    for s in (-1, 1):
        box(x+s*24, y-znak*10, z, 10, 31, 48, 'pancerz', c=2)
        for t in (-1, 1):
            cyl(x+s*24, y+znak*5.5, z+15*t, 2, 1.3, 'tytan', 8, 'Y')
    cyl(x, y+znak*2, z, 22, 7, 'tytan', 32, 'Y')
    cyl(x, y+znak*6, z, 19, 4, 'szew', 32, 'Y')
    grupa(KOL, 'Bateria burtowa ' + burta, (x, y+znak*7, z))
    v = y+znak*16
    box(x-4, v, z, 44, 18, 34, 'ciemny', c=4)
    box(x-5, v+znak*8, z, 37, 10, 25, 'pancerz', c=4)
    box(x-7, v+znak*13, z, 23, 2, 16, 'szary', b=.45, c=.7)
    for s in (-1, 1):
        h = z+s*11
        cyl(x+14, v, h, 7, 17, 'stal', 20, 'Y')
        _lufa(x+15, x+94, v, h, 2.1)
        box(x-6, v, z+17*s, 31, 22, 4, 'szary', c=6)
        cyl(x+14, v+znak*8.6, h, 4, 2.4, 'nikiel', 12, 'Y')
        cyl(x+14, v+znak*10, h, 2.8, 1.2, 'ciemny', 12, 'Y')
        for u in (-12, -8, -4):
            box(x+u, v+znak*14, z+s*3.5, 1.5, 1, 5, 'stal', b=.18)


def _dziob():
    grupa(KOL, 'Działa osiowe dziobu', (2607, 0, -57))
    # Wszystkie wyloty mieszczą się za opancerzoną krawędzią klina.
    for s in (-1, 1):
        for odstep,z,koniec,r in ((57,-47,2627,2.8),(57,-68,2627,2.8),
                                   (40,-57,2635,3.2),(21,-57,2645,4.0)):
            y = s*odstep
            cyl(2606,y,z,2.15*r,10,'pancerz',20,'X')
            cyl(2611,y,z,1.9*r,4.5,'wnetrze',20,'X')
            _lufa(2612,koniec,y,z,r)


def zbuduj():
    """Rozstaw w układzie kadłuba. Lufy w położeniu marszowym celują wzdłuż +X."""
    for znak, burta in ((1, 'L'), (-1, 'P')):
        _glowna((1725, znak * 149, 12), burta)
        _wieza_dalmierza((2162, znak * 61, 11), burta, znak)
        _obrona((2320, znak * 151, 1), burta, znak)
        _burtowa((2362, znak * 196, -44), burta, znak)
    _srodkowa((1783, 0, 7))
    _dziob()
