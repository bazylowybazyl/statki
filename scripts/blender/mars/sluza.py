"""Dolny port dokujący Marsa. Głębokość d rośnie od stępki ku statkowi gościa."""

from math import cos, sin, tau

from kadlub import KIL
from stocznia import belka, box, bryla, cyl, grupa, plyta


X = 1474


def _punkt(a, r, d, t=0):
    """Rzut w układzie zacisku. t mierzymy wzdłuż stycznej do pierścienia."""
    return X + r*cos(a) - t*sin(a), r*sin(a) + t*cos(a), -d


def _blok(a, r, d, dr, dt, h, kolor, t=0, b=.36, c=0):
    box(*_punkt(a, r, d, t), dr, dt, h, kolor, b, c, a)


def _wieniec(profil, kolor, faza=.3, kat=0, luk=tau, n=64):
    """Pełna obręcz lub zamknięty wycinek. Profil zawiera pary (promień, głębokość)."""
    pelny = luk == tau
    m = len(profil)
    punkty = []
    sciany = []
    for i in range(n if pelny else n+1):
        a = kat + (i/n-.5)*luk
        punkty.extend(_punkt(a, r, d) for r, d in profil)
    for i in range(n):
        u = i*m
        v = (u+m) % len(punkty)
        for j in range(m):
            k = (j+1) % m
            sciany.append((u+j, u+k, v+k, v+j))
    if not pelny:
        sciany.extend((tuple(reversed(range(m))), tuple(range(n*m, (n+1)*m))))
    bryla(punkty, sciany, kolor, faza)


def _kolnierz():
    # Pełne dno komory, gardziel i szeroka stopa rozprowadzająca obciążenia.
    cyl(X, 0, -144.5, 68, 11, 'grafit', 48, b=.9, r2=77.5)
    cyl(X, 0, -150.5, 69, 5, 'tytan', 48, b=.64)
    cyl(X, 0, -164, 52, 30, 'wnetrze', 48, b=.7, r2=57)
    cyl(X, 0, -154, 60, 4, 'stal', 48, b=.55)
    cyl(X, 0, -159.8, 55.8, 2.7, 'rdza', 48, b=.3)
    cyl(X, 0, -170, 55, 3.5, 'stal', 48, b=.42)
    cyl(X, 0, -178.2, 35, 3.8, 'szew', 48, b=.35)
    for i in range(8):
        a = i*tau/8
        _wieniec([(56, 149), (69, 144), (74, 145), (71, 151), (60, 156),
                  (56, 156)], 'pancerz', .5, a, .65, 6)
        for t in (-15, 15):
            cyl(*_punkt(a, 61.5, 154.6, t), 2.15, 2.8, 'stal', 8, b=.23)
            cyl(*_punkt(a, 61.5, 156, t), 1.32, 1, 'nikiel', 6, b=.12)


def _grodz():
    # Dwie odsuwane połówki, ich styk podwójnie załamany przy centralnym ryglu.
    obrys = [(-30, .65), (-8, .65), (-5, 3.4), (5, 3.4), (8, .65),
             (30, .65), (30, 7), (25, 18), (16, 26), (7, 30),
             (-7, 30), (-16, 26), (-25, 18), (-30, 7)]
    for s in (-1, 1):
        plyta([(X+x, s*y) for x,y in obrys], -183, -179, 'pancerz', .46)
        box(X, 14*s, -183.5, 42, 18, 2, 'grafit', .38, 5)
        box(X, 14*s, -184, 40, 16, 2.6, 'szary', .33, 4)
        box(X, 26*s, -183.3, 17, 3, 1.2, 'czerwien', .14, .7)
        for t in (-1, 1):
            box(X+18*t, 5*s, -184, 14, 3.4, 3, 'tytan', .3, .7)
            box(X+18*t, 5*s, -185.5, 8, 1.6, .7, 'nikiel', .12)
            box(X+24*t, 11*s, -183.2, 4, 7, 1.5, 'stal', .2, 1)
        box(X-7, 14*s, -185.3, 12, 5, 1.15, 'stal', .18, 1)
        box(X-7, 14*s, -185.9, 8, 1.5, .75, 'tytan', .11)
        for j in range(3):
            box(X+6+j*3, 14*s, -185.4, 1.2, 9, .7, 'jasny', .12)
    cyl(X, 0, -182, 6.2, 6, 'stal', 12, b=.36)
    cyl(X, 0, -185, 4.7, 2, 'tytan', 8, b=.23)
    box(X, 0, -186, 6, 1.65, 1, 'szew', .15)


def _gniazdo():
    # Otwór w pierścieniu odsłania cofniętą grodź. Od wewnątrz widoczna jest
    # stożkowa prowadnica, a na czole dwie niezależne bieżnie uszczelniające.
    _wieniec([(32, 176), (54, 174), (56, 178), (56, 191), (53, 195),
              (37, 195), (32, 187)], 'stal', .55)
    _wieniec([(31.2, 179), (32.6, 179), (33, 187), (36.8, 193),
              (34.8, 193), (31.2, 187)], 'tytan', .19)
    _wieniec([(35, 192), (51, 192), (51, 198), (48, 201),
              (37, 201), (35, 199)], 'grafit', .35)
    _wieniec([(36, 199), (40, 199), (40, 202.3), (37, 202.3),
              (36, 201)], 'nikiel', .17)
    _wieniec([(40, 200), (44, 200), (44, 201.6), (40, 201.6)], 'szew', .14)
    _wieniec([(44, 199), (48, 199), (47, 202.2), (44, 202.2)], 'tytan', .19)
    for i in range(16):
        a = (i+.5)*tau/16
        _blok(a, 41.9, 201.6, 1.3, 4.8, .6, 'nikiel', b=.12)


def _zacisk(a, czerwony):
    # Dwa tłoczyska i widełki na wspólnym sworzniu. Szczęka zachodzi na bieżnię.
    _blok(a, 60, 155.5, 13, 23, 8, 'ciemny', b=.65, c=2)
    _blok(a, 55.5, 179, 14, 24, 13, 'grafit', b=.85, c=3)
    for t in (-6.7, 6.7):
        belka(_punkt(a, 60.5, 157, t), _punkt(a, 58, 167, t), 3.65, 'tytan', 14)
        belka(_punkt(a, 58.5, 165, t), _punkt(a, 56, 176, t), 2, 'nikiel', 14)
        belka(_punkt(a, 59, 164, t), _punkt(a, 58, 167, t), 4, 'stal', 14)
        _blok(a, 56.5, 190, 13, 6.5, 19, 'pancerz', t, .6, 1.8)
    belka(_punkt(a, 58, 187, -12.4), _punkt(a, 58, 187, 12.4), 4, 'tytan', 14)
    _blok(a, 59, 192, 9, 11, 18, 'szary', b=.64, c=2)
    _blok(a, 55.3, 200.3, 16, 18, 6.5, 'czerwien' if czerwony else 'jasny', b=.57, c=2.7)
    _blok(a, 53.8, 202.9, 10.5, 13.5, 3.2, 'stal', b=.35, c=1.6)
    for t in (-3.5, 3.5):
        cyl(*_punkt(a, 54, 204.4, t), 1.65, 1.2, 'nikiel', 6, b=.1)
    _blok(a, 63.3, 191.5, 1.4, 7, 6, 'grafit', b=.22)
    _blok(a, 64, 191.5, .75, 4, 2.2, 'led', b=.1)


def _baliza(a, numer):
    # Lampy na obrzeżu widoczne od strony podejścia. Białe wyznaczają oś,
    # podwójne białe wskazują dziób przy wyrównywaniu obrotu pojazdów.
    _wieniec([(49, 184), (57, 184), (59, 188), (59, 196),
              (55, 199), (49, 199)], 'pancerz', .47, a, .32, 4)
    _blok(a, 53, 199, 6.6, 14, 2.5, 'szew', b=.3, c=1.5)
    if numer == 0:
        for t in (-3, 3):
            _blok(a, 53, 200.2, 2.8, 4.3, 1.4, 'bialy', t, .2)
    else:
        _blok(a, 53, 200.2, 2.8, 9.5, 1.4, 'bialy' if numer == 4 else 'led', b=.2)
    _blok(a, 58.6, 191, 1.5, 11, 6.8, 'ciemny', b=.28, c=.5)
    for d in (189.5, 192.5):
        _blok(a, 59.4, d, 1.4, 8, 1.2, 'tytan', b=.18)


def zbuduj():
    grupa(KIL, 'Stępka • dolna śluza', (X, 0, -143))
    _kolnierz()
    _grodz()
    _gniazdo()
    for i in range(8):
        _zacisk((i+.5)*tau/8, i % 2 == 0)
        _baliza(i*tau/8, i)
