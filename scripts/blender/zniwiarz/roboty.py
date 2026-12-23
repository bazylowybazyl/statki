# Roboty: woźnica (nośnik wlewków), koparka, sortownik, dron towarowy. Początek na gruncie w środku rzutu.
from kit import *
from wspolne import *


def buduj(nazwa, lod):
    m = Siatka(nazwa, lod)
    {'woznica': woznica, 'koparka': koparka, 'sortownik': sortownik, 'dron': dron}[nazwa](m)
    return m


def ramie_male(m, nazwa, s, L1, L2, a1, a2, a3, D, przewody=2):
    """Lżejsze ramię robota: te same 4 ogniwa co ramie(), mniej brył. Początek na obrotnicy."""
    k = lambda a: (math.cos(math.radians(a)), math.sin(math.radians(a)))
    (c1, s1), (c2, s2), (c3, s3) = k(a1), k(a2), k(a3)
    P1 = (0., 0., 5.*s)
    P2 = (P1[0]+L1*c1, 0., P1[2]+L1*s1)
    P3 = (P2[0]+L2*c2, 0., P2[2]+L2*s2)
    osl = os_podnoszaca(m)
    cz = m.czesc(nazwa, 'ramie', [((0, 0, 0), (0, 0, 1)), (P1, osl), (P2, osl), (P3, osl)])

    def w1(x, y, z): return (P1[0]+x*c1-z*s1, y, P1[2]+x*s1+z*c1)
    def w2(x, y, z): return (P2[0]+x*c2-z*s2, y, P2[2]+x*s2+z*c2)
    m.cz = cz
    if m.lod:
        m.og = 1
        m.pudlo(-4*s, 4*s, -4*s, 4*s, 0, 6*s, GRAFIT, pomin=(0,))
        m.og = 2
        m.belka_zb(w1(-2*s, 0, 0), w1(L1*.5, 0, 2*s), 6*s, 6*s, 6*s, 8*s, ZOLTY, konce=False)
        m.belka_zb(w1(L1*.5, 0, 2*s), w1(L1+3*s, 0, 0), 6*s, 8*s, 5.4*s, 6*s, ZOLTY, konce=False)
        m.og = 3
        m.belka_zb(w2(-5*s, 0, 1.4*s), P3, 5*s, 6.4*s, 4*s, 4*s, ZOLTY, konce=False)
        m.og = 4
        with m.uklad(P3, obry=a3):
            for z in (-1, 1):
                m.belka_zb((0, 0, z*1.6*s), (D, 0, z*1.*s), 4.4*s, 3.4*s, 2.6*s, 1.2*s, GRAFIT, konce=False)
        m.cz = m.og = 0
        return cz
    f = .3*s
    m.og = 1
    m.obrot((0, 0, 0), (0, 0, 1), [(6*s, 0), (6*s, 1.4*s), (5.4*s, 2*s), (0, 2*s)], 14, [STAL, STAL, GRAFIT], [0, 90, 0])
    for y in (-1, 1):
        m.wyciag('y', [(-3.6*s, 2*s), (3.6*s, 2*s), (2.*s, 7.2*s), (-2.*s, 7.2*s)], y*3.1*s, y*4.4*s, ZOLTY, f, pomin=(0,))
        m.tarcza_osi((0, y*4.4*s, 5*s), (0, y, 0), 2.1*s, .8*s, 10, STAL, GRAFIT, 0)
    m.og = 2
    with m.uklad(P1, obry=a1):
        m.wyciag('y', [(-2.4*s, -2.*s), (L1*.4, -2.4*s), (L1-3*s, -2.*s), (L1-3*s, 2.2*s), (L1*.62, 4.4*s), (L1*.36, 5.4*s), (1*s, 2.9*s), (-2.4*s, 2.*s)], -2.9*s, 2.9*s, ZOLTY, f*1.2)
        for y in (-1, 1):
            q = [(3*s, y*2.9*s, -.6*s), (L1*.42, y*2.9*s, -.9*s), (L1*.42, y*2.9*s, 3.4*s), (4.6*s, y*2.9*s, 1.6*s)]
            m.plyta(q if newell(q)[1]*y > 0 else q[::-1], .4*s, GRAFIT, .3*s)
            m.wyciag('y', [(L1-6*s, -1.9*s), (L1+1*s, -2.8*s), (L1+2.8*s, 0), (L1+1*s, 2.8*s), (L1-6*s, 2.2*s)], y*2.8*s, y*3.8*s, GRAFIT, f)
            m.tarcza_osi((L1, y*3.8*s, 0), (0, y, 0), 2.3*s, .9*s, 10, STAL, GRAFIT, 0)
    m.og = 3
    with m.uklad(P2, obry=a2):
        m.wyciag('y', [(-5.4*s, 1.4*s), (-1*s, -2.6*s), (3*s, -2.6*s), (L2+1.4*s, -1.6*s), (L2+1.4*s, 1.6*s), (L2*.4, 3.*s), (-3*s, 4.2*s), (-5.4*s, 3.6*s)], -2.5*s, 2.5*s, ZOLTY, f*1.2)
        for y in (-1, 1):
            q = [(3.4*s, y*2.5*s, -1.5*s), (L2-3*s, y*2.5*s, -.9*s), (L2-3.6*s, y*2.5*s, 1.*s), (3.4*s, y*2.5*s, 2.*s)]
            m.plyta(q if newell(q)[1]*y > 0 else q[::-1], .35*s, GRAFIT, .25*s)
            m.tarcza_osi((L2, y*2.4*s, 0), (0, y, 0), 1.7*s, .8*s, 10, STAL, GRAFIT, 0)
    m.silownik((4.4*s, 0, 2.4*s), w1(L1*.46, 0, -3.*s), 1.15*s, (1, 2), .5)
    m.silownik(w1(L1*.34, 0, 6.6*s), w2(-4.6*s, 0, 4.6*s), 1.*s, (2, 3), .55)
    m.silownik(w2(L2*.2, 0, 4.4*s), dod(P3, (1.*s*c3-2.6*s*s3, 0, 1.*s*s3+2.6*s*c3)), .8*s, (3, 4), .55, n=6)
    m.og = 4
    with m.uklad(P3, obry=a3):
        m.wyciag('y', [(-1.8*s, -1.6*s), (3*s, -2.6*s), (5*s, -2.6*s), (5*s, 2.6*s), (3*s, 2.8*s), (-1.8*s, 1.8*s)], -1.9*s, 1.9*s, GRAFIT, f)
        m.obrot((4.8*s, 0, 0), (1, 0, 0), [(3*s, 0), (3*s, 1.2*s), (0, 1.2*s)], 10, [STAL, GRAFIT], [40, 0])
        for z in (-1, 1):
            for y in (-1, 1):
                g = [(5.4*s, y*1.5*s, z*2.*s), (D*.55, y*1.8*s, z*4.8*s), (D*.85, y*1.7*s, z*3.8*s), (D, y*1.6*s, z*.9*s)]
                for i in range(3):
                    m.belka_zb(g[i], g[i+1], (1.4-.15*i)*s, (2.5-.4*i)*s, (1.25-.15*i)*s, (2.1-.6*i)*s, (ZOLTY, GRAFIT, STAL)[i], konce=i == 2)
            m.pret((D*.66, -1.8*s, z*4.4*s), (D*.66, 1.8*s, z*4.4*s), .5*s, STAL, 5)
    for i in range(przewody):
        y = (i-(przewody-1)/2)*1.9*s
        pk = [((-4*s, y, 4.6*s), 1), ((-4.6*s, y, 8*s), 1), (w1(3*s, y, 5.2*s), 2), (w1(L1*.36, y, 7.6*s), 2), (w1(L1-5*s, y, 6.6*s), 2),
              (w2(-3*s, y*1.2, 8.4*s), 3), (w2(5*s, y, 5.4*s), 3), (w2(L2-2*s, y, 4.6*s), 3), (dod(P3, (2*s*c3-2.4*s*s3, y*.8, 2*s*s3+2.4*s*c3)), 4)]
        q, seg = splajn([p for p, _ in pk], (1, 2, 1, 1, 2, 2, 1, 1))
        og = [pk[a][1] if j == 0 or seg[j-1] != a else pk[min(a+1, len(pk)-1)][1] for j, a in enumerate(seg)]
        og[-1] = 4
        m.og = 1
        m.rura(q, .5*s, 5, CIEMNY, og=og)
    m.cz = m.og = 0
    return cz


def woznica(m):
    """Niski nośnik na czterech gąsienicach ze stosem wlewków między kłonicami."""
    lod = m.lod
    f = .14
    with m.grupa('gasienice'):
        for x in (-9.6, 9.6):
            for s in (1, -1):
                y0, y1 = (5.2, 8.9) if s > 0 else (-8.9, -5.2)
                gasienica_mala(m, x-6.6, x+6.6, y0, y1, 3.1, 2.3, 4, s)
                if lod:
                    m.wyciag('y', [(x-5.8, 5.7), (x+5.8, 5.7), (x+4.6, 6.6), (x-4.6, 6.6)], y0-.1, y1+.25, ZOLTY, pomin=(0,))
                if lod == 0:
                    # osłona i wahacz
                    m.wyciag('y', [(x-5.6, 4.6), (x+5.6, 4.6), (x+6.4, 5.4), (x+4.6, 6.6), (x-4.6, 6.6), (x-6.4, 5.4)], y0-.1, y1+.25, ZOLTY, f)
                    m.belka_zb((x, s*5.4, 3.2), (x, s*3., 4.2), 3.4, 1.8, 2.4, 2., GRAFIT, .1)
                    m.obrot((x, s*8.9, 3.4), (0, s, 0), [(1., -.4), (1., .5), (0, .6)], 8, [STAL, GRAFIT], [40, 0])
    with m.grupa('rama'):
        m.pudlo(-16, 16, -4.4, 4.4, 2.4, 6.8, GRAFIT, f) if lod == 0 else None
        m.pudlo(-16.4, 16.4, -8.6, 8.6, 6.8, 8.2, GRAFIT, f, dol=lod == 0, maty={1: PASY, 3: PASY} if lod else None)
        if lod == 0:
            for s in (1, -1):
                m.pudlo(-16.2, 16.2, s*8.6-.35, s*8.6+.35, 7., 8.7, ZOLTY, .12)
                for x in (-13.2, -6.6, 0, 6.6):
                    m.belka_zb((x, s*8.1, 8.2), (x, s*8.1, 14.6), 1.1, .9, .9, .7, ZOLTY, .1)
                    m.belka((x, s*7.6, 8.4), (x, s*5.6, 8.4), .9, .5, GRAFIT, konce=False)
            for x, d in ((16.4, 1), (-16.4, -1)):
                m.wyciag('y', [(x, 6.2), (x+d*1.2, 6.8), (x+d*1.2, 8.4), (x, 9.2)], -8, 8, PASY, .1)
                for y in (-6.6, 6.6):
                    m.lampa((x+d*1.1, y, 9.2), (d, 0, -.25), .55)
        else:
            for s in (1, -1):
                q = [(-16.4, s*8.9, 6.9), (16.4, s*8.9, 6.9), (16.4, s*8.9, 8.7), (-16.4, s*8.9, 8.7)]
                m.wielokat(q if newell(q)[1]*s > 0 else q[::-1], ZOLTY)
                for x in (-13.2, -6.6, 0, 6.6):
                    m.belka((x, s*8.1, 8.2), (x, s*8.1, 14.2), 1.1, .9, ZOLTY, konce=False)
    with m.grupa('naped'):
        # przedni klin: agregat pod pancerną pokrywą, wąska szczelina czujników, dwa lidary
        m.wyciag('y', [(9.8, 8.2), (16., 8.2), (16.8, 9.3), (14.4, 11.4), (9.8, 12.4)], -7.4, 7.4, GRAFIT, .25, pomin=(0,), maty={3: ZOLTY} if lod else None)
        S = lambda x, y, d=0.: (x+d*.66, y, 9.3+(16.8-x)*.875+d*.75)
        if lod:
            m.wielokat([S(16.2, -3.6, .25), S(16.2, 3.6, .25), S(15.6, 3.6, .25), S(15.6, -3.6, .25)], CZUJNIK)
        else:
            m.plyta([S(16.5, -5.6), S(16.5, 5.6), S(15.2, 5.6), S(15.2, -5.6)], .15, CIEMNY, .1)
            for y0, y1 in ((-4.8, -1.6), (-1.1, 1.1), (1.6, 4.8)):
                m.plyta([S(16.1, y0, .15), S(16.1, y1, .15), S(15.6, y1, .15), S(15.6, y0, .15)], .15, CZUJNIK, .05)
            T = lambda x, y: (x, y, 11.4+(14.4-x)*.217)
            for y0, y1, k in ((-7.1, -2.9, ZOLTY), (2.9, 7.1, ZOLTY)):
                m.plyta([T(14.2, y0), T(14.2, y1), T(10., y1), T(10., y0)], .3, k, .16)
                m.plyta([S(15., y0), S(15., y1), S(14.6, y1), S(14.6, y0)], .2, PASY, .08)
            wentylator(m, 'wentylator', (12.1, 0, 11.9), (-.2, 0, 1), 2.1, .6, 6)
            for s in (1, -1):
                q = [(10.3, s*7.4, 8.8), (14.8, s*7.4, 8.8), (13.7, s*7.4, 10.8), (10.3, s*7.4, 11.6)]
                m.zaluzja(q if newell(q)[1]*s > 0 else q[::-1], 6, gl=.22, rama=GRAFIT)
                m.obrot((15.4, s*6.7, 10.2), (0, 0, 1), [(.75, 0), (.75, .7), (.55, .75), (.55, 1.35), (.75, 1.4), (.75, 1.7), (0, 1.8)], 9, [GRAFIT, GRAFIT, CZUJNIK, GRAFIT, GRAFIT, GRAFIT])
                for y in (2.2, 3.4, 4.6):
                    m.rura(zaokraglij([(9.9, s*y, 10.8), (9., s*y, 10.6), (8.8, s*(y+.6), 9.), (7.6, s*(y+2.6), 8.5)], .8, 2), .24, 5, CIEMNY)
                # zasobniki energii między wózkami
                m.pudlo(-2.8, 2.8, s*6.4-1.9, s*6.4+1.9, 2.7, 6.6, GRAFIT, .18, dol=True)
                q = [(-2.3, s*8.3, 3.2), (2.3, s*8.3, 3.2), (2.3, s*8.3, 6.), (-2.3, s*8.3, 6.)]
                m.plyta(q if newell(q)[1]*s > 0 else q[::-1], .18, ZOLTY if s > 0 else GRAFIT, .12)
                m.lampa((2.9, s*8.4, 6.3), (0, s, -.8), .4)
            m.pret((10.4, 6.6, 12.4), (10.4, 6.6, 16.6), .09, STAL, 4)
            m.pudlo(10.15, 10.65, 6.35, 6.85, 16.6, 17.1, CZUJNIK, dol=True)
    with m.grupa('ladunek'):
        # wlewki w dwóch stosach na przekładkach
        if lod:
            m.pudlo(-15.8, -4.2, -7, 7, 8.4, 14.8, WLEWEK)
            m.pudlo(-3.4, 9.2, -7, 7, 8.4, 12.6, WLEWEK)
        else:
            for x0, x1, warstwy in ((-15.8, -4.2, 3), (-3.4, 9.2, 2)):
                for w in range(warstwy):
                    z = 8.9+w*2.15
                    for x in (x0+2, x1-2):
                        m.pudlo(x-.4, x+.4, -6.8, 6.8, z-.55, z, CIEMNY)
                    for i in range(4):
                        d = m.los.uniform(-.35, .35)
                        y = -5.25+3.5*i
                        m.pudlo(x0+d, x1+d, y-1.6, y+1.6, z, z+1.6, WLEWEK, .18 if w == warstwy-1 or i in (0, 3) else 0)
                # pasy mocujące przez stos
                for x in (x0+3.6, x1-3.6):
                    h = 8.9+warstwy*2.15-.5
                    m.pudlo(x-.25, x+.25, -7.1, 7.1, h, h+.14, ZOLTY)
                    for y in (-7.1, 7.1):
                        m.pudlo(x-.25, x+.25, y-.07, y+.07, 8.2, h+.1, ZOLTY)


def koparka(m):
    """Gąsienicowa koparka bez kabiny: chwytak na długim ramieniu, przeciwwaga z agregatem."""
    lod = m.lod
    f = .16
    with m.grupa('podwozie'):
        for s in (1, -1):
            y0, y1 = (3.6, 7.4) if s > 0 else (-7.4, -3.6)
            gasienica_mala(m, -9.4, 7.4, y0, y1, 3., 2.6, 5, s)
            if lod:
                m.wyciag('y', [(-7.2, 5.6), (5.2, 5.6), (3.6, 6.), (-5.6, 6.)], y0-.1, y1+.2, ZOLTY, pomin=(0,))
            if lod == 0:
                m.wyciag('y', [(-6.6, 4.2), (4.6, 4.2), (5.4, 4.9), (3.6, 6.), (-5.6, 6.), (-7.4, 4.9)], y0-.1, y1+.2, GRAFIT, f, maty={3: ZOLTY})
        m.pudlo(-6.4, 4.4, -3.7, 3.7, 1.6, 5.2, GRAFIT, .2 if lod == 0 else 0)
        if lod == 0:
            # lemiesz podporowy
            m.wyciag('y', [(8.2, .3), (8.8, .3), (9.6, 1.6), (9.4, 3.4), (8.8, 3.4), (8.8, 1.8)], -7.2, 7.2, ZOLTY, .1)
            for y in (-2.6, 2.6):
                m.belka((4, y, 2.2), (8.9, y, 1.6), 1, 1., GRAFIT, .1)
                m.silownik((4.2, y*.4, 3.6), (8.8, y*.8, 2.8), .45, (None, None), .5, n=7)
            for i in range(5):
                m.pudlo(8.1, 9.1, -6.4+3.2*i-.9, -6.4+3.2*i+.9, 0, .7, STAL)
    x0 = -1.2
    with m.grupa('ramie'), m.uklad((x0+2.2, 0, 6.4)):
        cz = ramie_male(m, 'ramie', .42, 13.2, 10.4, 52, -28, -78, 7.6)
    with m.grupa('nadwozie'):
        # nadwozie jedzie z obrotnicą (ogniwo 1)
        with m.ogniwo(cz, 1):
            if lod:
                m.pudlo(-10, 5, -5.6, 5.6, 6., 7., GRAFIT, dol=True)
                m.wyciag('y', [(-9.4, 7), (-1.6, 7), (-1.6, 10.2), (-3.2, 11.6), (-9.4, 11.6)], -5.3, 5.3, ZOLTY, pomin=(0,))
                m.wyciag('y', [(-11.6, 6.4), (-9.4, 6.4), (-9.4, 11.), (-10.6, 11.), (-11.6, 9.6)], -5.5, 5.5, GRAFIT, pomin=(1,))
                m.pudlo(-1.6, 4.4, 3.1, 5.4, 7, 9.6, ZOLTY)
                m.pudlo(-1.6, 4.4, -5.4, -3.1, 7, 9.6, GRAFIT)
                m.wielokat([(4.6, -4.9, 8.1), (4.6, -3.6, 8.1), (4.6, -3.6, 9.), (4.6, -4.9, 9.)], CZUJNIK)
                for s in (1, -1):
                    q = [(-8.8, s*5.45, 7.6), (-5.4, s*5.45, 7.6), (-5.4, s*5.45, 10.4), (-8.8, s*5.45, 10.4)]
                    m.wielokat(q if newell(q)[1]*s > 0 else q[::-1], CIEMNY)
            else:
                m.obrot((x0+1.4, 0, 5.2), (0, 0, 1), [(4., 0), (4., .9), (3.4, .9)], 16, [STAL, STAL], [0, 0])
                m.pudlo(-10, 5, -5.6, 5.6, 6., 7., GRAFIT, .18, dol=True)
                m.wyciag('y', [(-9.4, 7), (-1.6, 7), (-1.6, 10.2), (-3.2, 11.6), (-8.4, 11.6), (-9.4, 10.6)], -5.3, 5.3, ZOLTY, .25, pomin=(0,))
                m.wyciag('y', [(-11.6, 6.4), (-9.6, 6.4), (-9.2, 11.), (-10.6, 11.), (-11.6, 9.6)], -5.5, 5.5, GRAFIT, .25)
                m.plyta([(-11.6, 4.6, 7), (-11.6, -4.6, 7), (-11.6, -4.6, 9), (-11.6, 4.6, 9)], .2, PASY, .12)
                for s in (1, -1):
                    q = [(-8.8, s*5.3, 7.6), (-5.4, s*5.3, 7.6), (-5.4, s*5.3, 10.4), (-8.8, s*5.3, 10.4)]
                    m.zaluzja(q if newell(q)[1]*s > 0 else q[::-1], 6, gl=.25, rama=GRAFIT)
                    q = [(-5, s*5.3, 7.4), (-2, s*5.3, 7.4), (-2, s*5.3, 10), (-3.2, s*5.3, 11.2), (-5, s*5.3, 11.2)]
                    m.plyta(q if newell(q)[1]*s > 0 else q[::-1], .2, GRAFIT, .12)
                    # moduły czujników po bokach ramienia
                    m.wyciag('y', [(-1.4, 7), (4, 7), (4.6, 7.8), (4.2, 9.6), (-1.4, 9.6)], s*3.1, s*5.4, GRAFIT if s < 0 else ZOLTY, .18, pomin=(0,))
                    q = [(4.62, s*3.4, 7.9), (4.62, s*5.1, 7.9), (4.28, s*5.1, 9.3), (4.28, s*3.4, 9.3)]
                    m.plyta(q if newell(q)[0] > 0 else q[::-1], .15, CIEMNY, .1)
                    q = [(4.8, s*3.8, 8.3), (4.8, s*4.7, 8.3), (4.65, s*4.7, 8.9), (4.65, s*3.8, 8.9)]
                    m.plyta(q if newell(q)[0] > 0 else q[::-1], .12, CZUJNIK, .05)
                    m.lampa((3.6, s*4.3, 10.1), (1, 0, -.3), .5)
                    m.lampa((-1.8, s*4.6, 12.), (1, s*.2, -.4), .5, slup=1.4)
                wentylator(m, 'wentylator', (-5.8, 0, 11.6), (0, 0, 1), 1.8, .6, 6)
                m.obrot((-8, 3.4, 11.6), (0, 0, 1), [(.5, 0), (.5, 2), (.7, 2.1), (.7, 2.7), (.45, 2.7), (.4, 2), (0, 2)], 8, [STAL, STAL, GRAFIT, GRAFIT, CIEMNY, CIEMNY])
                m.porecz([(-8.6, -5, 11.6), (-3.4, -5, 11.6)], 1.1, 2.6, r=.07)
                # klapy, żebra przeciwwagi, magistrala hydrauliki do obrotnicy
                m.plyta([(-3.8, 1.4, 11.6), (-3.8, 4.7, 11.6), (-5., 4.7, 11.6), (-5., 1.4, 11.6)], .2, GRAFIT, .12)
                m.plyta([(-8., -2.4, 11.6), (-8., 2., 11.6), (-9.2, 2., 11.2), (-9.2, -2.4, 11.2)], .2, GRAFIT, .12)
                for y in (-4.4, -2.2, 0, 2.2, 4.4):
                    m.belka((-11.7, y, 7.), (-10.9, y, 10.9), .5, .6, GRAFIT, .08)
                for i, y in enumerate((-1.6, -.8, 0, .8, 1.6)):
                    m.rura(splajn([(-1.7, y, 9.4), (-.6, y, 9.6), (.2, y*.9, 8.6), (.6, y*.8, 7.4)], 2)[0], .26, 5, CIEMNY)
                for s in (1, -1):
                    m.belka((-9.4, s*5.75, 6.5), (4.6, s*5.75, 6.5), .3, 1., ZOLTY, .06)
                    m.drabina((-1.4, s*5.8, 5.6), (-1.4, s*5.8, 9.8), (1, 0, 0), szer=.9, krok=.7)
                m.pret((-8, -3.4, 11.6), (-8, -3.4, 15.4), .08, STAL, 4)
                m.pudlo(-8.2, -7.8, -3.6, -3.2, 15.4, 15.9, CZUJNIK, dol=True)


def sortownik(m):
    """Kołowy robot sortujący: sześć kół, dwa ramiona, kosz z podziałem na stal i beton."""
    lod = m.lod
    f = .14
    R = 2.7
    with m.grupa('kola'):
        for i, x in enumerate((-8.6, -.8, 7.8)):
            for s in (1, -1):
                y = s*4.6
                cz = m.czesc(f'kolo_{"LP"[s < 0]}{i+1}', 'walec', [((x, y+s*1.1, R), (0, 1, 0))])
                with m.ogniwo(cz, 1):
                    if lod:
                        m.obrot((x, y, R), (0, s, 0), [(R, 0), (R, 2.2), (0, 2.2)], 8, [CIEMNY, ZOLTY])
                        continue
                    m.obrot((x, y-s*.1, R), (0, s, 0), [(0, 0), (R*.86, 0), (R*.94, .3), (R*.94, 2.2), (R*.84, 2.4), (R*.62, 2.4), (R*.5, 1.7), (R*.2, 2.5), (0, 2.5)], 12,
                            [CIEMNY, CIEMNY, CIEMNY, CIEMNY, CIEMNY, ZOLTY, ZOLTY, STAL], [0]*8)
                    for j in range(9):
                        a = 2*PI*j/9
                        c, q = math.cos(a), math.sin(a)
                        yy = y+s*(.5+.9*(j % 2))
                        m.belka((x+c*R*.9, yy, R+q*R*.9), (x+c*R, yy, R+q*R), .6, 1.5, CIEMNY)
    with m.grupa('rama'):
        m.wyciag('y', [(-12.4, 4.2), (-11, 2.6), (10.6, 2.6), (12.8, 4.4), (12.8, 6), (-12.4, 6)], -3.9, 3.9, GRAFIT, f, pomin=(1,))
        m.pudlo(-12, 11.6, -6.6, 6.6, 6, 7.2, GRAFIT, f, dol=lod == 0, maty={'a': ZOLTY, 'b': ZOLTY, 1: PASY} if lod else None)
        if lod == 0:
            for i, x in enumerate((-8.6, -.8, 7.8)):
                for s in (1, -1):
                    m.wyciag('y', [(x-3, 4.8), (x-2.2, 5.9), (x+2.2, 5.9), (x+3, 4.8), (x+3.3, 5.1), (x+2.5, 6.4), (x-2.5, 6.4), (x-3.3, 5.1)], s*4.3, s*7.3, ZOLTY, .1)
                    m.belka((x, s*3.6, R+.2), (x, s*4.6, R), 1.2, 1.2, GRAFIT)
            m.wyciag('y', [(12.6, 3.6), (13.6, 4.), (13.6, 6.), (12.6, 7)], -5.6, 5.6, PASY, .1)
    with m.grupa('kosz'):
        # kosz: przedział stali i betonu
        if lod:
            m.pudlo(-12, -1.6, -6.2, 6.2, 7.2, 11.6, GRAFIT, maty={2: BETON})
        else:
            for s in (1, -1):
                m.wyciag('y', [(-12.2, 7.2), (-1.4, 7.2), (-1.8, 11.8), (-12.2, 11.8)], s*5.9, s*6.5, GRAFIT, .12)
                for x in (-10.6, -7.2, -3.8):
                    m.belka_zb((x, s*6.8, 7.2), (x, s*6.8, 12), .8, .7, .7, .5, ZOLTY)
            m.pudlo(-12.4, -11.8, -5.9, 5.9, 7.2, 11.8, GRAFIT, .12)
            m.pudlo(-1.8, -1.2, -5.9, 5.9, 7.2, 12.2, ZOLTY, .12)
            m.pudlo(-11.8, -1.8, -.3, .3, 7.2, 11.4, GRAFIT, .1)
            m.wielokat([(-11.8, -5.9, 9), (-1.8, -5.9, 9), (-1.8, 5.9, 9), (-11.8, 5.9, 9)], CIEMNY)
            los = random.Random(5)
            for i in range(7):
                x, y = -10.4+3.3*(i % 3)+los.uniform(-.4, .4), 1.6+1.5*(i//3)
                with m.uklad((x, y, 9.4+los.uniform(0, .8)), obrz=los.uniform(0, 90), obrx=los.uniform(-25, 25), obry=los.uniform(-20, 20)):
                    m.pudlo(-1.1, 1.1, -.9, .9, -.7, .8, BETON)
            for i in range(8):
                y = -5.2+.62*i
                with m.uklad((-6.8+los.uniform(-.5, .5), y, 9.6+los.uniform(0, 1.1)), obrz=los.uniform(-7, 7), obry=los.uniform(-4, 4)):
                    m.pudlo(-4.4, 4.4, -.28, .28, -.3, .3, WLEWEK, dol=True)
    with m.grupa('wieza'):
        m.wyciag('y', [(-.8, 7.2), (6.4, 7.2), (6.9, 8.6), (5.6, 11.6), (3.4, 13), (-.8, 13)], -2.9, 2.9, ZOLTY, .2, pomin=(0,))
        if lod:
            m.wielokat([(7.0, -1.8, 9.6), (7.0, 1.8, 9.6), (6.7, 1.8, 10.3), (6.7, -1.8, 10.3)], CZUJNIK)
            m.pret((.6, 0, 13), (.6, 0, 19), .5, ZOLTY, 3)
        else:
            m.plyta([(6.85, -2.5, 8.9), (6.85, 2.5, 8.9), (5.75, 2.5, 11.4), (5.75, -2.5, 11.4)], .2, CIEMNY, .12)
            m.plyta([(6.78, -2., 9.6), (6.78, 2., 9.6), (6.46, 2., 10.3), (6.46, -2., 10.3)], .35, CZUJNIK, .06)
            for s in (1, -1):
                q = [(0, s*2.9, 8.4), (4.6, s*2.9, 8.4), (3.2, s*2.9, 12), (0, s*2.9, 12)]
                m.zaluzja(q if newell(q)[1]*s > 0 else q[::-1], 5, gl=.22)
                m.lampa((4.6, s*2.2, 13), (1, s*.2, -.6), .5)
                m.rura(zaokraglij([(1, s*2.9, 10), (1.4, s*4.4, 10), (5, s*4.8, 7.7)], 1, 2), .25, 5, CIEMNY)
            m.kratownica((.6, 0, 13), (.6, 0, 18.4), .9, .9, 3, ZOLTY, .11, 3)
            m.pudlo(-.2, 1.6, -.9, .9, 18.4, 19.6, GRAFIT, .1, dol=True)
            m.plyta([(1.6, -.6, 18.7), (1.6, .6, 18.7), (1.6, .6, 19.3), (1.6, -.6, 19.3)], .12, CZUJNIK, .06)
    with m.grupa('ramiona'):
        for s, a1, a2, yaw in ((1, 58, -30, 24), (-1, 46, -12, -38)):
            with m.uklad((8.8, s*4.6, 7.2), obrz=yaw):
                ramie_male(m, f'ramie_{"LP"[s < 0]}', .3, 7.6, 6.6, a1, a2, -82, 5.4, 1)


def dron(m):
    """Ciężki dron: osiem wirników parami na czterech ramionach, na linach paleta wlewków (z = 0 to spód palety)."""
    lod = m.lod
    ZK = 27.      # oś kadłuba
    f = .16
    KON = [(x*17.5, y*18.6) for x in (1, -1) for y in (1, -1)]
    RW = 11.2
    with m.grupa('wirniki'):
        for i, (x, y) in enumerate(KON):
            sx, sy = (1 if x > 0 else -1), (1 if y > 0 else -1)
            for j, z in enumerate((ZK+5.2, ZK-1.2) if lod == 0 else (ZK+5.2, ZK-1.2)):
                cz = m.czesc(f'wirnik_{"PT"[x < 0]}{"LP"[y < 0]}{"gd"[j]}', 'wirnik', [((x, y, z), (0, 0, 1 if (i+j) % 2 else -1))])
                with m.ogniwo(cz, 1):
                    n = 3
                    if lod == 0:
                        m.obrot((x, y, z-.3), (0, 0, 1), [(1.1, 0), (1.1, .7), (.7, 1), (0, 1)], 9, [STAL, STAL, STAL], [0, 60, 0])
                    for k in range(n):
                        a = 2*PI*k/n+.5*i+j
                        zn = 1 if (i+j) % 2 else -1
                        u, v = (math.cos(a), math.sin(a), 0), (-math.sin(a)*zn, math.cos(a)*zn, 0)

                        def B(r, t, h): return dod((x, y, z), dod(raz(u, r), dod(raz(v, t), (0, 0, h))))
                        if lod:
                            q = [B(1, -.6, .1), B(RW, -.5, .1), B(RW, .5, .1), B(1, .6, .1)]
                            m.wielokat(q if newell(q)[2] > 0 else q[::-1], GRAFIT)
                            m.wielokat(q if newell(q)[2] < 0 else q[::-1], GRAFIT)
                            continue
                        # łopata ze skręceniem: korzeń, najszersze miejsce, końcówka
                        prz = [(.9, .5, .35), (3.2, .95, .32), (RW-1.6, .7, .16), (RW, .42, .08)]
                        for (r0, c0, h0), (r1, c1, h1) in zip(prz, prz[1:]):
                            g = [B(r0, c0, h0), B(r1, c1, h1), B(r1, -c1, -h1), B(r0, -c0, -h0)]
                            mt = ZOLTY if r1 == RW else GRAFIT
                            g = g if newell(g)[2] > 0 else g[::-1]
                            m.wielokat([dod(p, (0, 0, .07)) for p in g], mt)
                            m.wielokat([ode(p, (0, 0, .07)) for p in g][::-1], mt)
    with m.grupa('ramiona'):
        for x, y in KON:
            sx, sy = (1 if x > 0 else -1), (1 if y > 0 else -1)
            a, b = (sx*4.6, sy*3.4, ZK+.6), (x, y, ZK+2.2)
            if lod:
                m.belka_zb(a, b, 2.4, 2.6, 1.8, 1.8, GRAFIT, konce=False)
                m.obrot((x, y, ZK-1), (0, 0, 1), [(1.8, 0), (1.8, 1.8), (2.2, 1.9), (2.2, 4.3), (1.8, 6)], 4, [GRAFIT, None, ZOLTY, GRAFIT])
                m.belka(mie(a, b, .42), mie(a, b, .74), 2.7, 2.8, ZOLTY, konce=False)
                continue
            s = mie(a, b, .46)
            m.belka_zb(a, s, 2.8, 3.2, 2.2, 2.4, GRAFIT, f)
            m.belka_zb(mie(a, b, .42), mie(a, b, .74), 2.9, 3., 2.5, 2.5, ZOLTY, f)
            m.belka_zb(mie(a, b, .7), b, 1.9, 2., 1.7, 1.6, GRAFIT, f, konce=False)
            m.obrot((x, y, ZK-1), (0, 0, 1), [(.9, 0), (1.9, .5), (1.9, 1.7), (2.3, 1.9), (2.3, 4.2), (1.9, 4.4), (1.9, 5.4), (.9, 6)], 14,
                    [STAL, GRAFIT, ZOLTY, ZOLTY, ZOLTY, GRAFIT, STAL], [0, 0, 60, 0, 60, 0, 0])
            k = jed((x, y, 0))
            m.pudlo(x+k[0]*2.3-.35, x+k[0]*2.3+.35, y+k[1]*2.3-.35, y+k[1]*2.3+.35, ZK+1.7, ZK+2.6, CZUJNIK, dol=True)
            for d in (-.6, .6):
                p = (-k[1]*d, k[0]*d, 0)
                m.rura([dod(dod(a, p), (0, 0, 2)), dod(dod(mie(a, b, .3), p), (0, 0, 2.2)), dod(dod(mie(a, b, .8), p), (0, 0, 1.5)), dod(dod(mie(a, b, .92), p), (0, 0, 1.2))], .22, 4, CIEMNY)
            # żebra chłodzące silnika i zastrzał
            for j in range(10):
                w = 2*PI*j/10
                m.belka((x+math.cos(w)*2.35, y+math.sin(w)*2.35, ZK+1.1), (x+math.cos(w)*2.35, y+math.sin(w)*2.35, ZK+3.1), .28, .3, GRAFIT, konce=False)
            m.pret(dod(mie(a, b, .12), (0, 0, -1.4)), dod(mie(a, b, .55), (0, 0, -.9)), .28, STAL, 5)
            # płoza
            q = (sx*5.4, sy*4.4, ZK-1)
            m.belka_zb(q, (sx*7.4, sy*6.6, ZK-6.4), .9, 1.1, .6, .7, GRAFIT, .08)
            m.belka((sx*5.6, sy*6.7, ZK-6.6), (sx*9.6, sy*6.7, ZK-6.6), 1., .5, STAL, .08)
    with m.grupa('kadlub'):
        pr = [(-7.4, ZK-1.6), (6.2, ZK-1.6), (8.6, ZK+.4), (7.6, ZK+2.6), (4.4, ZK+3.8), (-5.8, ZK+3.8), (-8.4, ZK+1.6)]
        m.wyciag('y', pr, -4.6, 4.6, GRAFIT, .3)
        if lod:
            m.pudlo(-5.4, 5, -3.6, 3.6, ZK+3.8, ZK+6.2, ZOLTY)
            m.wielokat([(8.7, -2.4, ZK+1.1), (8.7, 2.4, ZK+1.1), (8.35, 2.4, ZK+1.8), (8.35, -2.4, ZK+1.8)], CZUJNIK)
            for s in (1, -1):
                q = [(-6.6, s*4.9, ZK-1), (5.6, s*4.9, ZK-1), (7.4, s*4.9, ZK+.6), (6.8, s*4.9, ZK+2.2), (-7, s*4.9, ZK+1.6)]
                m.wielokat(q if newell(q)[1]*s > 0 else q[::-1], ZOLTY)
        else:
            m.sciety(-5.8, 4.8, -3.9, 3.9, ZK+3.6, ZK+6.4, 1., .8, ZOLTY, .3)
            for s in (1, -1):
                q = [(-6.6, s*4.6, ZK-1), (5.6, s*4.6, ZK-1), (7.4, s*4.6, ZK+.6), (6.8, s*4.6, ZK+2.2), (-7, s*4.6, ZK+1.6)]
                m.plyta(q if newell(q)[1]*s > 0 else q[::-1], .3, ZOLTY, .2)
                q = [(-4.6, s*4.9, ZK-.4), (.6, s*4.9, ZK-.4), (.6, s*4.9, ZK+1.5), (-4.6, s*4.9, ZK+1.3)]
                m.zaluzja(q if newell(q)[1]*s > 0 else q[::-1], 5, gl=.22)
                m.lampa((7.2, s*3.4, ZK-1.9), (.6, 0, -1), .55)
            m.plyta([(8.55, -3.4, ZK+.6), (8.55, 3.4, ZK+.6), (7.75, 3.4, ZK+2.4), (7.75, -3.4, ZK+2.4)], .18, CIEMNY, .1)
            m.plyta([(8.5, -2.6, ZK+1.1), (8.5, 2.6, ZK+1.1), (8.2, 2.6, ZK+1.7), (8.2, -2.6, ZK+1.7)], .32, CZUJNIK, .06)
            m.zaluzja([(-4.4, -2.4, ZK+6.4), (-.6, -2.4, ZK+6.4), (-.6, 2.4, ZK+6.4), (-4.4, 2.4, ZK+6.4)], 5, gl=.25, rama=GRAFIT)
            m.obrot((2, 0, ZK+6.4), (0, 0, 1), [(1.4, 0), (1.4, .5), (.9, 1), (0, 1)], 12, [GRAFIT, GRAFIT, STAL], [0, 60, 0])
            for s in (1, -1):
                m.belka((-9.4, s*6.7, ZK-6.6), (9.4, s*6.7, ZK-6.6), .5, .35, GRAFIT)
                m.rura(zaokraglij([(-6.4, s*2.4, ZK+3.8), (-7.6, s*2.4, ZK+3.6), (-8.4, s*2.4, ZK+1.8), (-8., s*2.4, ZK-.6)], .8, 2), .3, 5, CIEMNY)
                m.plyta([(3.4, s*2.2-1.1, ZK+6.4), (3.4, s*2.2+1.1, ZK+6.4), (0., s*2.2+1.1, ZK+6.4), (0., s*2.2-1.1, ZK+6.4)], .14, GRAFIT, .1) if s > 0 else None
            m.wyciag('y', [(-9.6, ZK-.4), (-7.6, ZK-1), (-7.8, ZK+3.4), (-9.8, ZK+2.4)], -3.2, 3.2, GRAFIT, .2)
            m.zaluzja([(-9.62, 2.7, ZK), (-9.62, -2.7, ZK), (-9.78, -2.7, ZK+2), (-9.78, 2.7, ZK+2)], 5, gl=.2)
            # wciągarka pod kadłubem
            m.pudlo(-3.4, 3.4, -2.4, 2.4, ZK-3, ZK-1.6, GRAFIT, .15, dol=True)
            m.walec((-2.2, 0, ZK-3.4), (2.2, 0, ZK-3.4), 1.1, 12, STAL, faza=.15)
    with m.grupa('ladunek'):
        hak = (0, 0, ZK-6.4)
        if lod == 0:
            m.pret((0, 0, ZK-3.6), hak, .2, STAL, 4)
            m.obrot((0, 0, ZK-7.2), (0, 0, 1), [(.3, 0), (.9, .3), (.9, 1.1), (.3, 1.5)], 8, [ZOLTY, ZOLTY, ZOLTY])
        else:
            m.pret((0, 0, ZK-1.6), hak, .3, STAL, 3)
        for sx in (1, -1):
            for sy in (1, -1):
                m.pret((sx*5.6, sy*3.6, 4.8 if lod == 0 else 4), hak, .14 if lod == 0 else .22, STAL, 3)
        if lod:
            m.pudlo(-6.6, 6.6, -4.4, 4.4, 0, 4.6, WLEWEK, dol=True)
        else:
            m.pudlo(-7, 7, -4.6, 4.6, .3, 1, GRAFIT, .1, dol=True)
            for y in (-3.6, 0, 3.6):
                m.pudlo(-6.8, 6.8, y-.4, y+.4, 0, .4, GRAFIT)
            for w in range(2):
                for i in range(4):
                    y = -3.3+2.2*i
                    d = m.los.uniform(-.25, .25)
                    m.pudlo(-6.4+d, 6.4+d, y-1, y+1, 1.05+1.7*w, 2.6+1.7*w, WLEWEK, .14 if w else 0)
            for x in (-4.4, 4.4):
                m.pudlo(x-.3, x+.3, -4.75, 4.75, 1, 4.5, CIEMNY)
                for s in (1, -1):
                    m.pudlo(x-.5, x+.5, s*4.6-.3, s*4.6+.3, .8, 5., ZOLTY, .06)
