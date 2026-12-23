# Sekcja 3: rampa. Sortowanie, zjazd z wlewkami i kostkami do gruntu, dwa ramiona układające, lądowisko dronów.
from kit import *
from wspolne import *
import dal

ZP = 46.


def czw_y(q):
    """Czworokąt zwrócony ku +y."""
    return q if newell(q)[1] > 0 else q[::-1]


XG, XD = -14., -104.          # górna i dolna krawędź zjazdu
ZD = 2.2


def zj(x): return ZP+(ZD-ZP)*(XG-x)/(XG-XD)


# tory: (środek y, szerokość, ładunek)
TORY = [(-38, 17, BETON), (-19, 17, WLEWEK), (0, 17, WLEWEK), (19, 17, WLEWEK), (38, 17, BETON)]


def buduj(lod):
    m = Siatka('rampa', lod)
    if lod == 2:
        return dal.rampa(m, lambda mm: _ramiona(mm, 0))
    f = .7
    for s in (1, -1):
        for x in (56, -40):
            with m.uklad((x, s*104, 0), lustro=s < 0):
                wozek(m, False, 88)
    with m.grupa('kadlub'):
        m.wyciag('y', [(XD+34, 9), (76, 9), (76, 32), (XG-18, 32)], -88, 88, CIEMNY, pomin=(0,))
        m.poklad(XG, 76, -62, 62, ZP, 4, 6, GRAFIT)
        for s in (1, -1):
            with m.uklad(lustro=s < 0):
                _burta(m, f, s)
        kolnierz_przegubu(m, 74, 105, 47, 10, 79, 15, 9)
    _zjazd(m, f)
    _ladowisko(m, f)
    _ramiona(m, f)
    if lod == 0:
        _drobne(m)
    return m


def _burta(m, f, strona):
    lod = m.lod
    pas_burtowy(m, -86, 102, {1: PASY, 2: ZOLTY, 6: ZOLTY, 11: PASY, 12: ZOLTY})
    # nadburcie z przodu
    m.wyciag('y', [(52, 46), (102, 46), (102, 64), (62, 64), (52, 56)], 90, (105, 0, -.17), GRAFIT, .8, pomin=(0,), maty={3: ZOLTY})
    # skośna ściana zjazdu: żółty dźwigar jak na wzorze, od pokładu do gruntu
    pr = [(XD-1, .2), (XD+16, .2), (XG-6, ZP-9), (XG+22, ZP-4), (XG+22, ZP+11), (XG+2, ZP+11), (XD-1, 7.5)]
    m.wyciag('y', pr, 49, 56, ZOLTY, 1., maty={'b': ZOLTY, 'a': GRAFIT, 0: GRAFIT, 1: GRAFIT})
    # słup ramienia układającego
    m.sciety(-52, -20, 66, 98, 46, 57, 2.5, 2.5, GRAFIT, .8)
    V = lambda x, z: (x, 98-(z-46)*.227, z)
    m.plyta(czw_y([V(-50, 47.4), V(-37, 47.4), V(-39.6, 55.8), V(-48.4, 55.8)]), .8, ZOLTY, .4)
    m.plyta(czw_y([V(-36, 47.4), V(-22, 47.4), V(-23.6, 55.8), V(-38.6, 55.8)]), .8, GRAFIT, .4)
    w = lambda x, z: (x, 105-.17*z, z)
    for a, b, k in ((63, 76, PASY), (77, 90, ZOLTY), (91, 101.4, GRAFIT)):
        if lod and k == GRAFIT:
            continue
        q = [w(a, 47), w(b, 47), w(b, 63), w(a, 63)]
        m.plyta(q if newell(q)[1] > 0 else q[::-1], .9, k, .4)
    # pasy i żebra na dźwigarze zjazdu
    for i, t in enumerate((.1, .3, .5, .7, .9)):
        x = XD+8+(XG-XD-8)*t
        d = 5.4
        q = [(x-d, 56, zj(x-d)-3.4 if t > .15 else 1), (x+d, 56, zj(x+d)-5.6), (x+d, 56, zj(x+d)+3.4), (x-d, 56, zj(x-d)+3.4)]
        k = PASY if i % 2 else GRAFIT
        if lod == 0 or k == PASY:
            m.plyta(q if newell(q)[1] > 0 else q[::-1], .8, k, .35)
    if lod:
        m.wielokat([(-86, 88, ZP+.3), (50, 88, ZP+.3), (50, 98, ZP+.3), (-86, 98, ZP+.3)], POMOST)
    else:
        m.plyty([(-19, 88, ZP), (50, 88, ZP), (50, 98, ZP), (-19, 98, ZP)], m.podzial(9, .1), [0, 1], POMOST, .25, .2, .1)
        # tylny pokład burtowy i jego czoło: płyty, klapy, lampy, odboje
        m.plyty([(-85.4, 66, ZP), (-53, 66, ZP), (-53, 87.4, ZP), (-85.4, 87.4, ZP)], m.podzial(4), m.podzial(3), lambda i, j: POMOST if j == 0 else GRAFIT, .4, .35, .2)
        m.plyty([(-85.4, 88, ZP), (-53, 88, ZP), (-53, 97, ZP), (-85.4, 97, ZP)], m.podzial(5, .1), [0, 1], POMOST, .25, .2, .1)
        m.sciety(-74, -64, 71, 81, ZP, ZP+3.4, 1, 1, GRAFIT, .3)
        m.zaluzja([(-73, 72.4, ZP+3.4), (-65, 72.4, ZP+3.4), (-65, 79.6, ZP+3.4), (-73, 79.6, ZP+3.4)], 6, gl=.5, rama=STAL)
        for y0, y1, k in ((61.4, 74, GRAFIT), (74.6, 86, PASY), (86.6, 95.4, GRAFIT)):
            m.plyta([(-86, y1, 32), (-86, y0, 32), (-86, y0, 44.6), (-86, y1, 44.6)], .8, k, .4)
        for y in (68, 91):
            m.lampa((-87.4, y, 41.6), (-1, 0, -.6), 1.4)
        for y in (64, 80, 96):
            m.belka_zb((-85.6, y, 31), (-79, y, 24), 2.4, 3, 2, 1.4, GRAFIT, .3)
        # podpory zjazdu i osłony boczne
        for x in (-30, -48, -66):
            m.belka_zb((x, 60, 30), (x-2, 55, zj(x)-6), 3, 4, 2.4, 3, GRAFIT, .4)
        q = [(XG+20.6, 56, ZP+1), (XG+20.6, 56, ZP+9.6), (XG+4, 56, ZP+9.6), (XG-3, 56, ZP+5)]
        m.plyta(q if newell(q)[1] > 0 else q[::-1], .8, GRAFIT, .35)
    m.porecz([(-17, 97.4, 46.2), (51, 97.4, 46.2)], 1.9, 6)
    m.porecz([(-85, 97.4, 46.2), (-53, 97.4, 46.2)], 1.9, 6)
    m.porecz([(XG+2, 52.5, ZP+11), (XG+22, 52.5, ZP+11)], 1.8, 5)


def _zjazd(m, f):
    lod = m.lod
    x0 = 74.
    with m.grupa('zjazd'):
        # płyta nośna zjazdu
        m.wyciag('y', [(XD-1, .2), (XD+6, .2), (XG+1, ZP-7), (XG+1, ZP), (XD-1, ZD-.2)], -49, 49, GRAFIT if lod else CIEMNY, pomin=(0,))
        d = 1.7      # oś rolek nad dnem
        for y, sz, k in TORY:
            a, b = y-sz/2+1.1, y+sz/2-1.1
            if lod == 0:
                walki(m, x0-4, XG+1, a, b, ZP+d, ZP+d, 4.8, 1.1)
                walki(m, XG-2.5, XD+2, a, b, zj(XG-2.5)+d, ZD+d, 4.8, 1.1)
            else:
                m.wielokat([(x0, a, ZP+1.2), (x0, b, ZP+1.2), (XG, b, ZP+1.2), (XG, a, ZP+1.2)], STAL)
                m.wielokat([(XG, a, ZP+1.2), (XG, b, ZP+1.2), (XD, b, ZD+1.2), (XD, a, ZD+1.2)], STAL)
            _ladunek(m, y, sz, k, x0, d)
        # policzki torów
        for i in range(len(TORY)+1):
            y = -47.5+19*i
            k = ZOLTY if i in (0, 5) else GRAFIT
            m.belka((x0, y, ZP+1.6), (XG, y, ZP+1.6), 1.3 if lod == 0 else 1.8, 3.2, k, .2, konce=lod == 0)
            m.belka((XG, y, ZP+1.6), (XD, y, ZD+1.6), 1.3 if lod == 0 else 1.8, 3.2, k, .2, konce=lod == 0)
            if lod == 0:
                for x in range(int(XD)+8, int(XG), 12):
                    m.belka((x, y, zj(x)+2.8), (x+1.6, y, zj(x+1.6)+2.8), 2.1, 1.2, GRAFIT)
        # brama wylotowa nad krawędzią zjazdu
        for s in (1, -1):
            m.pudlo(XG+4, XG+12, s*52.5-4, s*52.5+4, ZP+8, ZP+27, ZOLTY, .7)
        m.pudlo(XG+3, XG+13, -56, 56, ZP+22, ZP+29, GRAFIT, .8, dol=True, maty={3: PASY if lod else GRAFIT})
        if lod == 0:
            for y0, y1, k in ((-55, -34, PASY), (-33, -12, ZOLTY), (12, 33, ZOLTY), (34, 55, PASY)):
                m.plyta([(XG+3, y0, ZP+22.8), (XG+3, y0, ZP+28.2), (XG+3, y1, ZP+28.2), (XG+3, y1, ZP+22.8)], .6, k, .3)
            for y, _, _ in TORY:
                m.lampa((XG+2.2, y, ZP+21.4), (-1, 0, -1.), 1.7)
                # czujnik liczący nad torem
                m.pudlo(XG+5, XG+9, y-2, y+2, ZP+17, ZP+22, GRAFIT, .3, dol=True)
                m.pudlo(XG+4.6, XG+5, y-1.2, y+1.2, ZP+18.4, ZP+19.4, CZUJNIK, dol=True)
            for s in (1, -1):
                m.belka((XG+8, s*48, ZP+22), (XG+8, s*40, ZP+22.5), 2, 2, ZOLTY)
                m.belka((XG+8, s*48.6, ZP+12), (XG+8, s*38, ZP+22.4), 1.6, 2, GRAFIT)
            m.porecz([(XG+3.6, -55, ZP+29), (XG+3.6, 55, ZP+29), (XG+12.4, 55, ZP+29), (XG+12.4, -55, ZP+29)], 1.8, 6, zam=True)
            # odboje i zęby na końcu zjazdu
            for y, sz, _ in TORY:
                m.wyciag('y', [(XD+1, .4), (XD+2, ZD+1.2), (XD-6, .9), (XD-7, .2)], y-sz/2+1.4, y+sz/2-1.4, STAL, .2)


def _ladunek(m, y, sz, k, x0, d):
    """Wiązki wlewków po 2 × 3 i kostki betonu, z nieregularnymi odstępami."""
    lod = m.lod
    los = random.Random(int(y)+70)
    x = x0-14
    while x > XD+9:
        kr = 8.6 if k == WLEWEK else 9.4
        pom = XG-kr/2-1 < x < XG+kr/2+1 or los.random() < .12
        if not pom:
            naz = x < XG
            z = (zj(x) if naz else ZP)+d+1.05
            kat = math.degrees(math.atan2(ZP-ZD, XG-XD)) if naz else 0
            with m.uklad((x, y, z), obry=kat):
                if k == BETON:
                    wys = 7.6
                    if lod:
                        m.pudlo(-kr/2, kr/2, -5.6, 5.6, 0, wys, BETON)
                    else:
                        for s in (-1, 1):
                            r = los.uniform(-.25, .25)
                            wlewek(m, r, s*3.1, 0, kr-.6, 5.6, wys*.5-.1, BETON, ostry=True)
                            wlewek(m, -r, s*3.1, wys*.5, kr-.6, 5.6, wys*.5-.1, BETON)
                elif lod:
                    m.pudlo(-kr/2, kr/2, -6, 6, 0, 4., WLEWEK)
                else:
                    for i in range(3):
                        ile = 2 if los.random() < .75 else 1
                        for w in range(ile):
                            m.pudlo(-kr/2+los.uniform(-.3, .3), kr/2+los.uniform(-.3, .3), -5.9+4*i, -2.2+4*i, 2.1*w, 2.1*w+1.95, WLEWEK, .3 if w == ile-1 else 0)
        x -= (11.4 if k == BETON else 11.)*los.uniform(.98, 1.12)


def _ladowisko(m, f):
    """Lądowisko dronów na słupach nad sortownią."""
    lod = m.lod
    X, R, Z = 46., 37., 77.
    n = 8
    with m.grupa('ladowisko'):
        ob = [(X+R*math.cos(2*PI*(i+.5)/n), R*1.02*math.sin(2*PI*(i+.5)/n)) for i in range(n)]
        m.wyciag('z', ob, Z-3.4, Z, GRAFIT, .7, maty={i: (PASY if i % 2 else ZOLTY) for i in range(n)}, pomin=('a',) if lod else ())
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.belka_zb((X+sx*21, sy*46, ZP), (X+sx*17, sy*26, Z-3), 5, 5, 4, 4, GRAFIT if lod == 0 else ZOLTY, .6)
        r2 = R*.72
        if lod == 1:
            m.obrot((X, 0, Z+.4), (0, 0, 1), [(r2, 0), (r2-3, 0)], 10, ZOLTY)
            m.pudlo(X-10, X+10, -1.6, 1.6, Z+.1, Z+.5, ZOLTY)
            return
        # płyty nawierzchni w pierścieniach, żółty krąg i znak
        for r0, r1, k, nn, g in ((R*.93, R*.8, None, 16, .3), (R*.78, R*.69, ZOLTY, 16, .3), (R*.67, R*.36, GRAFIT, 16, .25), (R*.34, 0, GRAFIT, 8, .25)):
            for i in range(nn):
                a0, a1 = 2*PI*(i+.03)/nn, 2*PI*(i+.97)/nn
                P = lambda r, a: (X+r*math.cos(a), r*math.sin(a), Z)
                q = [P(r0, a0), P(r0, a1), P(r1, a1), P(r1, a0)] if r1 else [P(r0, a0), P(r0, a1), (X, 0, Z)]
                m.plyta(q, g, (PASY if i % 4 == 0 else GRAFIT) if k is None else k, .15)
        for a, b, c, dd in ((-9, 9, -1.5, 1.5), (-9, -5.4, -7, 7), (5.4, 9, -7, 7)):
            m.pudlo(X+a, X+b, c, dd, Z+.2, Z+.55, ZOLTY)
        # kratownica pod płytą, barierka, światła
        for i in range(n):
            a, b = ob[i], ob[(i+1) % n]
            m.belka((X, 0, Z-6), (a[0]*.96+X*.04, a[1]*.96, Z-3.8), 1.8, 3.4, GRAFIT, .2)
            c = ((a[0]+b[0])/2, (a[1]+b[1])/2)
            m.pudlo(c[0]-.8, c[0]+.8, c[1]-.8, c[1]+.8, Z, Z+1.4, GRAFIT, .15)
            m.pudlo(c[0]-.5, c[0]+.5, c[1]-.5, c[1]+.5, Z+1.4, Z+2.1, CZUJNIK, dol=False)
            m.pudlo(a[0]-.6, a[0]+.6, a[1]-.6, a[1]+.6, Z, Z+1., LAMPA)
        for sx in (-1, 1):
            m.belka((X+sx*19, -30, 66), (X+sx*19, 30, 66), 2, 3, ZOLTY, .3)
            m.belka((X+sx*19, -30, 66), (X+sx*18, 0, Z-4), 1.4, 1.8, GRAFIT)
            m.belka((X+sx*19, 30, 66), (X+sx*18, 0, Z-4), 1.4, 1.8, GRAFIT)
        for y in (-42, 42):
            m.lampa((X+36, y*.5, Z+3), (-1, 0, -.35), 1.2, slup=3)


def _ramiona(m, f):
    """Dwa ramiona układające z wiązką wlewków w chwytaku."""
    def wiazka(sk):
        def rys(mm):
            for i in range(-1, 2):
                for w in (-1, 0) if mm.lod == 0 else (-.5,):
                    if mm.lod == 0:
                        mm.pudlo(12*sk+w*2.1*sk+1, 14*sk+w*2.1*sk+1, i*4*sk-1.9*sk, i*4*sk+1.9*sk, -9*sk, 9*sk, WLEWEK, .25, dol=True)
            if mm.lod:
                mm.pudlo(10.5*sk, 15*sk, -6*sk, 6*sk, -9*sk, 9*sk, WLEWEK, dol=True)
        return rys
    with m.grupa('ramiona'):
        for s, n, a1, a2, yaw in ((1, 'L', 50, -34, 152), (-1, 'P', 62, -22, -128)):
            with m.uklad((-36, s*82, 57.2), obrz=yaw):
                ramie(m, f'ramie_{n}', 1.22, 52, 50, a1, a2, -88, 'widly', 20, ladunek=wiazka(1.) if s > 0 else None)


def _drobne(m):
    with m.grupa('drobne'):
        for s in (1, -1):
            # agregaty, zbiorniki i rury na pokładzie burtowym
            agregat(m, 30, s*78, ZP, 14, 11, 8, s > 0)
            agregat(m, 14, s*78, ZP, 12, 11, 6, s < 0)
            agregat(m, -1, s*78, ZP, 10, 11, 7, False)
            for x in (44, 53):
                m.obrot((x, s*78, ZP), (0, 0, 1), [(3.8, 0), (3.8, 1), (3.5, 1.4), (3.5, 10), (3.7, 10.2), (3.7, 11.4), (3.4, 11.6), (2, 13), (0, 13.4)], 14,
                        [GRAFIT, GRAFIT, STAL, ZOLTY, ZOLTY, ZOLTY, STAL, STAL], [0, 90, 0, 60, 0, 60, 0, 0])
            for k in range(3):
                m.rura(zaokraglij([(72, s*(66+k*1.8), ZP+1.4), (4, s*(66+k*1.8), ZP+1.4), (-6, s*(68+k*1.4), ZP+1.4), (-14, s*(70+k*1.4), ZP+5), (-20, s*(72+k*1.6), 55)], 3, 3), (1., .6, .8)[k], 7, (STAL, CIEMNY, ZOLTY)[k])
            wieza_schodowa(m, 60, s*78, ZP, 63, 8, 5, 2)
            m.lampa((-84, s*92, ZP+8), (-1, 0, -.6), 1.6, slup=8)
            m.lampa((-20, s*94, ZP+9), (-.6, s*.5, -.8), 1.5, slup=9)
            m.drabina((-30, s*96.4, ZP), (-30, s*94.4, 57), (1, 0, 0))
            wentylator(m, f'wentylator_{"LP"[s < 0]}1', (70, s*81, ZP+2), (0, 0, 1), 8, 3.2)
            # tylny pomost obok zjazdu
            m.plyty([(-85, s*62-3, ZP), (-54, s*62-3, ZP), (-54, s*62+3, ZP), (-85, s*62+3, ZP)], m.podzial(5, .1), [0, 1], POMOST, .3, .2, .1)
            m.porecz([(-85, s*59.4, ZP), (-54, s*59.4, ZP)], 1.7, 5)
        # siłowniki podnoszące zjazd
        for y in (-28.5, 28.5):
            m.silownik((XG-10, y, 16), (XG-46, y, zj(XG-46)-3), 2.6, (None, None), .55)
