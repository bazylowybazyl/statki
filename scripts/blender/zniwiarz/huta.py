# Sekcja 2: huta. Otwarty pokład pieców, kadź na suwnicy, wlewnice, silosy, rury, kominy, chłodnice.
from kit import *
from wspolne import *
import dal

ZP = 46.   # poziom pokładu


def buduj(lod):
    m = Siatka('huta', lod)
    if lod == 2:
        return dal.huta(m)
    f = .7
    for s in (1, -1):
        for x in (75, -75):
            with m.uklad((x, s*104, 0), lustro=s < 0):
                wozek(m, False, 96)
    with m.grupa('kadlub'):
        m.pudlo(-136, 110, -88, 88, 9, 32, CIEMNY)
        m.poklad(-110, 110, -62, 62, ZP, 11, 6, GRAFIT)
        for s in (1, -1):
            with m.uklad(lustro=s < 0):
                pas_burtowy(m, -137, 137, {2: PASY, 3: ZOLTY, 9: ZOLTY, 10: PASY, 16: ZOLTY, 20: PASY} if s > 0 else {1: ZOLTY, 6: PASY, 7: ZOLTY, 13: ZOLTY, 19: PASY})
                _burty(m, f, s)
        kolnierz_przegubu(m, 109, 140, 47, 10, 79, 15, 9)
    _zasyp(m, f)
    _piec(m, f)
    _suwnica(m, f)
    _wlewnice(m)
    _boki(m, f)
    _tyl(m, f)
    if lod == 0:
        _drobne(m)
    return m


def _burty(m, f, strona):
    """Pancerne nadburcia z przodu i z tyłu; środek otwarty, żeby żar było widać z boku."""
    lod = m.lod
    for i, (a, b, h, k) in enumerate(((92, 136, 64, ZOLTY), (-136, -92, 62, GRAFIT))):
        p = [(a, 46), (b, 46), (b, h), (a+(8 if i == 0 else 0), h), (a, h-9)] if i == 0 else [(a, 46), (b, 46), (b, h-9), (b-8, h), (a, h)]
        m.wyciag('y', p, 90, (105, 0, -.17), GRAFIT, .8, pomin=(0,), maty={3: ZOLTY, 2: GRAFIT} if i == 0 else {2: ZOLTY})
        w = lambda x, z: (x, 105-.17*z, z)
        n = 4
        for j in range(n):
            x0, x1 = a+(b-a)*j/n, a+(b-a)*(j+1)/n
            kk = ((ZOLTY, GRAFIT, PASY, GRAFIT), (GRAFIT, PASY, GRAFIT, ZOLTY))[i][j]
            if lod and kk == GRAFIT:
                continue
            zg = h-9.6 if (i == 0 and j == 0) or (i == 1 and j == n-1) else h-1
            q = [w(x0+.4, 47), w(x1-.4, 47), w(x1-.4, zg), w(x0+.4, zg)]
            m.plyta(q if newell(q)[1] > 0 else q[::-1], .9, kk, .4)
    if lod == 0:
        for x in (-80, -56, -32, -8, 16, 40, 64):
            m.belka_zb((x, 97, 46), (x, 96.4, 51), 1.6, 1.4, 1.2, 1., GRAFIT, .2)
        m.plyty([(-91, 88, ZP), (91, 88, ZP), (91, 98, ZP), (-91, 98, ZP)], m.podzial(20, .1), [0, 1], POMOST, .25, .2, .1)
    elif lod == 1:
        m.wielokat([(-91, 88, ZP+.3), (91, 88, ZP+.3), (91, 98, ZP+.3), (-91, 98, ZP+.3)], POMOST)
    m.porecz([(-91, 97.4, 46.2), (91, 97.4, 46.2)], 1.9, 6)


def _zasyp(m, f):
    """Wieża zasypowa: gruz z taśmy, przesiewacz, dwie rury gazu do filtrów."""
    lod = m.lod
    with m.grupa('zasyp'):
        m.sciety(80, 110, -36, 36, ZP, 92, 3, 5, GRAFIT, 1.2, sx2=6)
        m.sciety(84, 107, -22, 22, 92, 104, 3, 4, GRAFIT, .9, maty={5: ZOLTY})
        for s in (1, -1):
            pr = [(95, s*33, 80), (95, s*52, 80), (95, s*66, 80), (95, s*66, 58), (74, s*66, 58), (62, s*66, 58)]
            m.rura(zaokraglij(pr, 9, 5) if lod == 0 else [pr[0], pr[2], pr[3], pr[5]], 4.2, 20 if lod == 0 else 6, STAL)
            for p, d in (((95, s*44, 80), (0, 1, 0)), ((95, s*66, 68), (0, 0, 1)), ((76, s*66, 58), (1, 0, 0))):
                kolnierz_rury(m, p, d, 4.2, GRAFIT, 14)
        # czoło wieży nad pokładem pieców: przesyp i żar w szczelinach
        X = lambda z: 80+(z-ZP)*6/46
        def cz(y0, y1, z0, z1, d=0.):
            q = [(X(z0)-d, y0, z0), (X(z0)-d, y1, z0), (X(z1)-d, y1, z1), (X(z1)-d, y0, z1)]
            return q if newell(q)[0] < 0 else q[::-1]
        m.belka_zb((82, 0, 78), (66, 0, 68.5), 16, 11, 12, 8, GRAFIT, .6, maty={2: ZOLTY} if lod else None)
        if lod == 1:
            m.plyta(cz(-32, -12, 60, 74), .8, ZOLTY)
            m.plyta(cz(12, 32, 60, 74), .8, ZOLTY)
            return
        m.belka_zb((80, 0, 83.5), (66, 0, 74.5), 17, 1.6, 13, 1.6, ZOLTY, .3)
        for y0, y1, z0, z1, k in ((-34, -12, 48, 58, GRAFIT), (12, 34, 48, 58, GRAFIT), (-33, -12, 59, 74, ZOLTY), (12, 33, 59, 74, ZOLTY), (-31, -12, 75, 90, GRAFIT), (12, 31, 75, 90, GRAFIT)):
            m.plyta(cz(y0, y1, z0, z1), 1., k, .45)
        for y in (-22, 22):
            m.zaluzja(cz(y-7, y+7, 78, 87, 1.), 6, gl=.6, rama=STAL)
        for i in range(5):
            m.wielokat(cz(-9, 9, 49+3.2*i, 50.3+3.2*i, .25), ZAR)
            m.wyciag('y', [(X(50.6+3.2*i)-1.6, 50.5+3.2*i), (X(50.6+3.2*i)+.5, 50.5+3.2*i), (X(50.6+3.2*i)+.5, 52+3.2*i), (X(50.6+3.2*i)-1., 52+3.2*i)], -9.6, 9.6, GRAFIT, .2)
        # boki wieży: rusztowanie, drabiny, płyty
        for s in (1, -1):
            Y = lambda z: s*(36-(z-ZP)*5/46)
            for a, b, z0, z1, k in ((84, 94, 47, 60, GRAFIT), (95, 108, 47, 60, ZOLTY), (85, 97, 61, 74, GRAFIT), (98, 108, 61, 72, GRAFIT), (86, 100, 87, 91, PASY)):
                q = [(a, Y(z0), z0), (b, Y(z0), z0), (b-.6, Y(z1), z1), (a+.6, Y(z1), z1)]
                m.plyta(q if newell(q)[1]*s > 0 else q[::-1], .8, k, .35)
            m.drabina((88, s*37.4, ZP), (89.5, s*32, 92), (1, 0, 0))
        m.porecz([(86.4, -30.6, 92), (106.6, -30.6, 92), (106.6, 30.6, 92), (86.4, 30.6, 92)], 1.8, 5, zam=True)
        for y in (-14, 0, 14):
            m.lampa((83.5, y, 93.6), (-1, 0, -.9), 1.5)
        for x, y in ((90, -12), (90, 12), (100, 0)):
            m.obrot((x, y, 104), (0, 0, 1), [(3.4, 0), (3.4, 1.4), (2.6, 2.2), (2.6, 4), (0, 4.6)], 14, [GRAFIT, GRAFIT, STAL, STAL], [0, 90, 0, 0])
        agregat(m, 101, -13, 104, 7, 8, 4, True)


def _piec(m, f):
    """Piec główny z lustrem stopu, dwa piece rafinacyjne z boku."""
    lod = m.lod
    n = 40 if lod == 0 else 14
    with m.grupa('piec'):
        for i, (x, y, R, zg) in enumerate(((48, 0, 23, 68), (52, 47, 11.5, 62), (52, -47, 11.5, 62))):
            H = zg-ZP
            if lod == 1:
                m.obrot((x, y, ZP), (0, 0, 1), [(R*1.08, 0), (R*1.02, H*.46), (R*1.06, H*.56), (R*1.04, H), (R*.86, H), (R*.8, H-3), (0, H-3)], n if i == 0 else 9, [GRAFIT, ZOLTY, GRAFIT, GRAFIT, ZAR, STOP])
                continue
            m.obrot((x, y, ZP), (0, 0, 1), [(R*1.14, 0), (R*1.14, 2), (R*1.02, 3), (R*1.02, H*.46), (R*1.08, H*.48), (R*1.08, H*.56), (R*1.02, H*.58),
                                            (R*1.02, H-3), (R*1.09, H-2.4), (R*1.09, H-.4), (R*1.05, H), (R*.86, H), (R*.8, H-3), (0, H-3)], n if i == 0 else 26,
                    [GRAFIT, GRAFIT, GRAFIT, STAL, ZOLTY, STAL, GRAFIT, GRAFIT, PASY if i == 0 else ZOLTY, GRAFIT, GRAFIT, ZAR, STOP],
                    [0, 90, 0, 60, 0, 60, 0, 0, 0, 127, 0, 0, 0])
            # żebra płaszcza i rury wodne dookoła
            k = 20 if i == 0 else 10
            for j in range(k):
                a = 2*PI*(j+.5)/k
                c, s = math.cos(a), math.sin(a)
                m.belka_zb((x+c*R*1.1, y+s*R*1.1, ZP+1), (x+c*R*1.05, y+s*R*1.05, ZP+H-2.6), 1.1, 2.2, .9, 1.6, GRAFIT, 0)
                if j % 2 == 0 and i == 0:
                    a2 = 2*PI*(j+1.)/k
                    c, s = math.cos(a2), math.sin(a2)
                    m.pret((x+c*R*1.1, y+s*R*1.1, ZP+3), (x+c*R*1.07, y+s*R*1.07, ZP+H*.46), .55, STAL, 6)
                    m.wielokat([(x+c*R*1.03-s*1.1, y+s*R*1.03+c*1.1, ZP+H*.66), (x+c*R*1.03-s*1.1, y+s*R*1.03+c*1.1, ZP+H*.78),
                                (x+c*R*1.03+s*1.1, y+s*R*1.03-c*1.1, ZP+H*.78), (x+c*R*1.03+s*1.1, y+s*R*1.03-c*1.1, ZP+H*.66)], ZAR)
            # pomost dookoła pieca
            zz = ZP+H*.56
            r1 = R*1.08+(4 if i == 0 else 2.6)
            m.obrot((x, y, zz), (0, 0, 1), [(R*1.05, 0), (r1, 0), (r1, .4)], n, [POMOST, ZOLTY], luk=(25, 335) if i == 0 else None)
            pp = [(x+(r1-.2)*math.cos(math.radians(a)), y+(r1-.2)*math.sin(math.radians(a)), zz) for a in range(28, 336, 14 if i == 0 else 28)]
            m.porecz(pp, 1.8, 6)
            for a in range(30, 336, 36 if i == 0 else 60):
                c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
                m.belka((x+c*(r1-.6), y+s*(r1-.6), zz), (x+c*R*1.08, y+s*R*1.08, zz-4), .5, .6, GRAFIT)
        # rynny spustowe ze stopem: piec → koryto, piece boczne → wlewnice
        for (a, b, w) in (((26, 0, 60), (13, 0, 57), 7), ((41, 47, 57), (-6, 38, 53.4), 4.4), ((41, -47, 57), (-6, -38, 53.4), 4.4)):
            m.belka(ode(a, (0, 0, 1.2)), ode(b, (0, 0, 1.2)), w, 2.4, GRAFIT, .3, maty={2: STOP})
            if lod == 0:
                s, _ = uklad_osi(ode(b, a))
                for z in (-1, 1):
                    v = raz(s, z*(w/2-.4))
                    m.belka(dod(a, dod(v, (0, 0, .5))), dod(b, dod(v, (0, 0, .5))), .9, 2.4, ZOLTY if w > 5 else GRAFIT, .15)
                for t in (.2, .55, .9):
                    p = mie(a, b, t)
                    m.belka((p[0], p[1], ZP), (p[0], p[1], p[2]-2), 1.1, 1.6, GRAFIT, .2)
                    if w < 5:
                        m.belka((p[0], p[1]-3, ZP), (p[0], p[1], p[2]-2), .6, .6, STAL)


def _suwnica(m, f):
    """Suwnica bramowa z przechyloną kadzią lejącą stal do koryta."""
    lod = m.lod
    X, Yb, ZG = -4., 68., 119.
    with m.grupa('suwnica'):
        for s in (1, -1):
            # tor jezdny i wózek nogi
            m.pudlo(-88, 72, s*Yb-2.2, s*Yb+2.2, ZP, ZP+2.4, GRAFIT, .3)
            for d in (-1, 1):
                m.belka_zb((X+d*15, s*Yb, ZP+7), (X+d*5, s*Yb, ZG-9), 6, 6.5, 6.5, 8, ZOLTY, .7, konce=lod == 0)
            m.pudlo(X-20, X+20, s*Yb-3.4, s*Yb+3.4, ZP+3, ZP+8.5, GRAFIT, .6)
            m.pudlo(X-10.4, X+10.4, s*Yb-3, s*Yb+3, ZP+34, ZP+38.5, ZOLTY, .5, dol=True)
            if lod:
                continue
            m.pudlo(-88, 72, s*Yb-.6, s*Yb+.6, ZP+2.4, ZP+3.2, STAL)
            for i in range(9):
                m.pudlo(-86+19*i, -84+19*i, s*Yb-3.4, s*Yb+3.4, ZP, ZP+1.4, GRAFIT)
            for x in (-16, -9, 9, 16):
                m.obrot((X+x, s*(Yb+2.4), ZP+4.6), (0, s, 0), [(2.6, 0), (2.6, 1.4), (1.2, 1.4), (1.2, 2.2), (0, 2.2)], 14, [CIEMNY, STAL, STAL, GRAFIT], [40, 0, 0, 0])
            m.plyta([(X-9, s*Yb+s*3.4, ZP+4), (X+9, s*Yb+s*3.4, ZP+4), (X+9, s*Yb+s*3.4, ZP+7.6), (X-9, s*Yb+s*3.4, ZP+7.6)][::-s], .35, PASY, .2)
            for d in (-1, 1):
                a, b = (X+d*14, s*(Yb+3.2), ZP+10), (X+d*6, s*(Yb+3.6), ZG-14)
                m.belka(mie(a, b, .08), mie(a, b, .42), 3.4, .7, GRAFIT, .15)
                m.belka(mie(a, b, .5), mie(a, b, .9), 3.4, .7, GRAFIT, .15)
                m.tarcza_osi((X+d*9.6, s*(Yb+3.2), ZP+36.2), (0, s, 0), 2.4, 1., 12, STAL, GRAFIT, 0)
            m.belka((X-11, s*Yb, ZP+37), (X+11, s*Yb, ZP+9.5), 1., 1.2, STAL)
            m.belka((X+11, s*Yb, ZP+37), (X-11, s*Yb, ZP+9.5), 1., 1.2, STAL)
            m.drabina((X+10.4, s*(Yb+3.4), ZP+9), (X+6.4, s*(Yb+4), ZG), (1, 0, 0))
        # dwa dźwigary skrzynkowe i wózek z wciągarkami
        for d in (-1, 1):
            m.pudlo(X+d*8.5-2.8, X+d*8.5+2.8, -Yb-6, Yb+6, ZG-9, ZG, ZOLTY, .8, dol=True)
            if lod == 0:
                for i in range(9):
                    y = -Yb+7+(2*Yb-14)*i/8
                    q = [(X+d*11.3, y-5.4, ZG-7.4), (X+d*11.3, y+5.4, ZG-7.4), (X+d*11.3, y+5.4, ZG-1.6), (X+d*11.3, y-5.4, ZG-1.6)]
                    m.plyta(q if d > 0 else q[::-1], .35, PASY if i in (0, 8) else ZOLTY if i % 2 else GRAFIT, .3)
                m.pudlo(X+d*8.5-.5, X+d*8.5+.5, -Yb-4, Yb+4, ZG, ZG+.8, STAL)
                m.porecz([(X+d*11.2, -Yb-5.5, ZG), (X+d*11.2, Yb+5.5, ZG)], 1.8, 6)
        for s in (1, -1):
            m.pudlo(X-11.3, X+11.3, s*(Yb+4)-2.4, s*(Yb+4)+2.4, ZG-8, ZG-1, GRAFIT, .6, dol=lod == 0)
        m.sciety(X-10, X+10, -11, 11, ZG+1, ZG+8.5, 2, 1.6, GRAFIT, .6)
        # kadź: przechylona ku korytu (−X)
        zk, Rk = 92., 13.
        for s in (1, -1):
            for dy in ((-1.5, 1.5) if lod == 0 else (0,)):
                for dx in ((-1.1, 1.1) if lod == 0 else (0,)):
                    m.pret((X+dx, s*8+dy, ZG+1), (X+dx, s*(Rk+2.2)+dy, zk+18), .22 if lod == 0 else .6, STAL, 3)
        kat = 52
        with m.uklad((X, 0, zk), obry=kat):       # oś kadzi przechylona o kat
            if lod == 1:
                m.obrot((0, 0, -14), (0, 0, 1), [(0, 0), (9.6, 0), (12.6, 24), (11, 24), (10.6, 20), (0, 20)], 10, [GRAFIT, STAL, ZOLTY, ZAR, STOP])
            else:
                m.obrot((0, 0, -14), (0, 0, 1), [(0, -.8), (6, -.8), (9.4, 0), (9.8, 3), (10.4, 3.2), (10.6, 5), (10.1, 5.2), (10.9, 11.5), (12., 11.6), (12.2, 14.6), (11.4, 14.8),
                                                 (12.1, 21), (13., 21.2), (13.1, 24), (12.6, 24.5), (11.2, 24.5), (10.9, 21), (0, 21)], 30,
                        [GRAFIT, GRAFIT, STAL, GRAFIT, GRAFIT, GRAFIT, STAL, ZOLTY, ZOLTY, ZOLTY, STAL, GRAFIT, GRAFIT, GRAFIT, GRAFIT, ZAR, STOP],
                        [0, 90, 0, 60, 0, 60, 0, 60, 0, 60, 0, 60, 0, 127, 0, 0, 0])
                for i in range(12):
                    a = 2*PI*(i+.5)/12
                    c, s = math.cos(a), math.sin(a)
                    m.belka((c*9.8, s*9.8, -10), (c*12.4, s*12.4, 7), .6, 1., GRAFIT)
                # dziób wylewowy
                m.belka_zb((-11.4, 0, 9.4), (-15.4, 0, 11.2), 6, 2.4, 3.6, 1.6, GRAFIT, .3, maty={2: STOP})
            for s in (1, -1):
                m.walec((0, s*11.6, 0), (0, s*16.6, 0), 2.6, 14 if lod == 0 else 5, STAL, faza=.4)
        # pałąk i haki
        for s in (1, -1):
            m.belka((X, s*(Rk+2.2), zk-1.5), (X, s*(Rk+2.2), zk+17.6), 3.2, 2.4, ZOLTY, .4)
            if lod == 0:
                m.tarcza_osi((X, s*(Rk+3.4), zk), (0, s, 0), 3.4, 1.2, 16, STAL, ZOLTY, 6)
                m.pudlo(X-2.4, X+2.4, s*(Rk+2.2)-1.8, s*(Rk+2.2)+1.8, zk+16, zk+20, GRAFIT, .4, dol=True)
        m.belka((X, -Rk-2.2, zk+18.4), (X, Rk+2.2, zk+18.4), 2.6, 2.6, ZOLTY, .4) if lod == 0 else None
        # strumień stali z dzioba do koryta
        c, s = math.cos(math.radians(kat)), math.sin(math.radians(kat))
        p0 = (X-15.4*c-11.2*s, 0, zk-15.4*s+11.2*c)
        pts = [p0, (p0[0]-1.7, 0, p0[2]-1.6), (p0[0]-3., 0, p0[2]-5), (p0[0]-3.9, 0, p0[2]-11), (p0[0]-4.3, 0, 57.6)]
        if lod == 0:
            m.rura(pts, [1.9, 1.7, 1.5, 1.4, 1.9], 8, STOP)
        else:
            m.pret(pts[0], pts[4], 2., STOP, 4)


def _wlewnice(m):
    """Koryto rozlewnicze i cztery rzędy wlewnic stygnących w drodze ku rampie."""
    lod = m.lod
    with m.grupa('wlewnice'):
        x0 = -23.
        # koryto
        forma(m, x0, 0, ZP+4, STOP, 13, 88 if lod else 86, 7.6)
        if lod == 0:
            for y in range(-36, 37, 12):
                m.belka((x0-8, y, ZP), (x0-6, y, ZP+10), 1.6, 1.8, GRAFIT, .2)
                m.belka((x0+8, y, ZP), (x0+6, y, ZP+10), 1.6, 1.8, GRAFIT, .2)
            for y in (-33, -15, 15, 33):
                m.belka_zb((x0-6, y, 56), (x0-12.4, y, 54.2), 4.4, 2.2, 3.2, 1.6, GRAFIT, .25, maty={2: STOP})
                m.pudlo(x0-10, x0+9, y-1, y+1, 61.5, 63, ZOLTY, .2, dol=True)
                m.silownik((x0+7, y, 63), (x0-6.5, y, 57.5), .7, (None, None), .5, n=8)
                m.belka((x0+8.4, y, ZP+10), (x0+8.4, y, 62), 1.4, 1.4, ZOLTY, .2)
        stany = [STOP, STOP, ZAR, ZAR, ZAR, WLEWEK, WLEWEK]
        for y in (-33, -15, 15, 33):
            m.pudlo(-112, -31, y-7, y+7, ZP, ZP+1.8 if lod == 0 else ZP+2.4, GRAFIT)
            for i, st in enumerate(stany):
                x = -36.5-11.4*i
                forma(m, x, y, ZP+2.4, st)
            if lod == 0:
                for s in (-1, 1):
                    m.pudlo(-112, -31, y+s*6.6-.35, y+s*6.6+.35, ZP+1.8, ZP+3, ZOLTY)
        if lod == 0:
            # kładka środkowa i szafy przy wlewnicach
            m.pudlo(-110, -32, -4, 4, ZP+2.4, ZP+3, POMOST, dol=True)
            m.porecz([(-110, 3.8, ZP+3), (-32, 3.8, ZP+3)], 1.7, 6)
            m.porecz([(-110, -3.8, ZP+3), (-32, -3.8, ZP+3)], 1.7, 6)
            for x in range(-106, -30, 15):
                for s in (-1, 1):
                    m.pudlo(x-.5, x+.5, s*3.4-.5, s*3.4+.5, ZP, ZP+2.4, GRAFIT)
                m.pret((x, 24, ZP), (x, 24, ZP+9), .25, GRAFIT, 4)
                m.lampa((x, 24, ZP+9), (0, .4, -1), 1.)
                m.pret((x, -24, ZP), (x, -24, ZP+9), .25, GRAFIT, 4)
                m.lampa((x, -24, ZP+9), (0, -.4, -1), 1.)


def _boki(m, f):
    """Lewa burta: silosy; prawa: filtry spalin i rurociągi."""
    lod = m.lod
    with m.grupa('boki'):
        for i in range(4):
            x = 22-18*i
            zbiornik(m, x, 80, ZP, 84 if i % 2 else 88, 7.6)
        # rurociąg nad silosami
        m.rura(zaokraglij([(62, 66, 58), (44, 66, 58), (38, 76, 58), (38, 80, 58), (38, 80, 92), (22, 80, 92), (-32, 80, 92), (-32, 80, 87)], 5, 3), 1.8 if lod == 0 else 2.2, 12 if lod == 0 else 4, STAL)
        # filtry workowe
        for i in range(3):
            x = 24-26*i
            m.sciety(x-11, x+11, -89, -74, 58, 78, 1.2, 1.2, GRAFIT, .6, dol=lod == 0)
            if lod == 0:
                for u in (-5.4, 5.4):
                    V = [(x+u-5, -88.6, 58), (x+u+5, -88.6, 58), (x+u+5, -74.4, 58), (x+u-5, -74.4, 58)]
                    W = [(x+u-1.2, -82.6, 50), (x+u+1.2, -82.6, 50), (x+u+1.2, -80.4, 50), (x+u-1.2, -80.4, 50)]
                    m.bryla(V+W, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [0, 3, 2, 1], [4, 5, 6, 7]], STAL, 0, pomin=(4,))
                for u in (-9.4, 9.4):
                    for v in (-87.6, -75.4):
                        m.belka((x+u, v, ZP), (x+u, v, 58), 1.1, 1.1, GRAFIT)
                for j in range(6):
                    a = x-9.6+3.35*j
                    m.belka((a, -88.7, 59.4), (a+.3, -87.9, 77), .7, .8, ZOLTY if j in (0, 5) else GRAFIT)
                q = [(x-6, -88.6, 63), (x+6, -88.6, 63), (x+6, -88.1, 73), (x-6, -88.1, 73)]
                m.zaluzja(q if newell(q)[1] < 0 else q[::-1], 8, STAL, gl=.6)
                m.plyta([(x-9, -86.8, 78), (x+9, -86.8, 78), (x+9, -76, 78), (x-9, -76, 78)], .6, ZOLTY if i == 1 else GRAFIT, .3)
                m.porecz([(x-9.6, -87.6, 78), (x+9.6, -87.6, 78), (x+9.6, -75.4, 78), (x-9.6, -75.4, 78)], 1.7, 5, zam=True)
                for u in (-5, 0, 5):
                    m.obrot((x+u, -81.5, 78.6), (0, 0, 1), [(1.4, 0), (1.4, 1.2), (.9, 1.8), (0, 1.8)], 10, STAL)
        # kolektor spalin nad filtrami do komina
        m.rura(zaokraglij([(62, -66, 58), (46, -66, 58), (42, -70, 62), (42, -81, 70), (42, -81, 88), (30, -81, 88), (-50, -81, 88), (-78, -70, 90), (-108, -44, 90), (-118, -36, 90)], 8, 3) if lod == 0 else
               [(62, -66, 58), (42, -78, 60), (42, -81, 88), (-50, -81, 88), (-118, -36, 90)], 3.6, 18 if lod == 0 else 6, STAL)
        if lod == 0:
            for x in (17, -9, -35):
                kolnierz_rury(m, (x, -81, 88), (1, 0, 0), 3.6, GRAFIT, 12)
            for x in (24, -2, -28):
                m.rura([(x, -81, 78), (x, -81, 85.5)], 2., 10, STAL)
                m.belka((x-6, -81, 79), (x-6, -81, 84.6), 1., 1., GRAFIT)
        # chłodnice skośne na obu burtach z tyłu
        for s in (1, -1):
            for i in range(3):
                x = -52-22*i
                radiator(m, (x, s*96, ZP+3), 20, 25, 34, s, 13) if s > 0 or i else None
            for i in range(3):
                x = -52-22*i
                if s < 0 and i == 0:
                    continue
                for u in (-8, 8):
                    m.belka((x+u, s*79, ZP), (x+u, s*83.6, ZP+21), 1.2, 1.4, GRAFIT, konce=False)
            for i in range(2):
                wentylator(m, f'wentylator_{"LP"[s < 0]}{i+1}', (-74-22*i, s*74, ZP+4.5), (0, 0, 1), 7.6, 3.4)
                if lod == 0:
                    m.pudlo(-74-22*i-8.4, -74-22*i+8.4, s*74-8.4, s*74+8.4, ZP, ZP+4.5, GRAFIT, .4)
        # wieża czujników
        else:
            x, y = 98, -56
            m.sciety(x-6, x+6, y-6, y+6, ZP, ZP+42, 1.5, 1.5, GRAFIT, .6)
            m.kratownica((x, y, ZP+42), (x, y, 138), 5, 5, 9, ZOLTY, .34)
            m.obrot((x, y, 138), (0, 0, 1), [(3, 0), (5.6, 1.4), (5.6, 4), (4.6, 4.8), (0, 4.8)], 18 if lod == 0 else 6, [GRAFIT, CZUJNIK if lod == 0 else GRAFIT, GRAFIT, GRAFIT], [0, 0, 90, 0])
            m.pret((x, y, 142.8), (x, y, 150), .3 if lod == 0 else .7, STAL, 4 if lod == 0 else 3)
            if lod == 0:
                for i, (h, r, a) in enumerate(((104, 3.4, 20), (114, 4.2, 200), (123, 2.8, 100))):
                    c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
                    m.pret((x+c*2.4, y+s*2.4, h), (x+c*5, y+s*5, h), .4, GRAFIT, 5)
                    m.obrot((x+c*5, y+s*5, h), (c, s, .25), [(0, 0), (r*.5, .25), (r, 1.7), (r*.93, 1.7), (r*.5, .6), (0, .5)], 16, [GRAFIT, GRAFIT, STAL, CIEMNY, CIEMNY])
                for h in (110, 128):
                    m.pudlo(x-4.4, x+4.4, y-4.4, y+4.4, h, h+.4, POMOST, dol=True)
                    m.porecz([(x-4.3, y-4.3, h+.4), (x+4.3, y-4.3, h+.4), (x+4.3, y+4.3, h+.4), (x-4.3, y+4.3, h+.4)], 1.6, 3, zam=True)
                m.drabina((x-3, y, ZP+42), (x-3, y, 138), (0, 1, 0))
                for a, b in ((-1, 0), (0, -1)):
                    q = [(x+a*5.6+b*3.6, y+b*5.6+a*3.6, ZP+6), (x+a*5.6-b*3.6, y+b*5.6-a*3.6, ZP+6), (x+a*4.9-b*3.2, y+b*4.9-a*3.2, ZP+30), (x+a*4.9+b*3.2, y+b*4.9+a*3.2, ZP+30)]
                    n = newell(q)
                    m.plyta(q if n[0]*a+n[1]*b > 0 else q[::-1], .5, ZOLTY, .3)


def _tyl(m, f):
    """Hala tylna z wylotem wlewków, trzy kominy, mieszek ku rampie."""
    lod = m.lod
    with m.grupa('tyl'):
        for s in (1, -1):
            m.wyciag('y', [(-136, 32), (-110, 32), (-110, 66), (-116, 76), (-130, 76), (-136, 70)], s*42, s*62, GRAFIT, .9, pomin=(0,))
        m.wyciag('y', [(-136, 66), (-108, 64), (-104, 70), (-112, 82), (-130, 82), (-136, 77)], -46, 46, GRAFIT, .9, maty={1: PASY, 0: CIEMNY})
        m.wielokat([(-113, -42, ZP), (-113, 42, ZP), (-113, 42, 66), (-113, -42, 66)], CIEMNY)
        mieszek(m, -136, -172, 40, 15, 72, faldy=11)
        komin(m, -120, 0, 82, 148, 6.4, 4.6, 14)
        komin(m, -121, 33, 80, 132, 5, 3.8)
        komin(m, -121, -33, 80, 132, 5, 3.8)
        if lod:
            return
        # osłony stóp kominów, przewody, światła nad wylotem
        for i in range(7):
            y = -36+12*i
            m.lampa((-104.6, y, 68), (1, 0, -.9), 1.3)
        for y0, y1, k in ((-44, -30, ZOLTY), (-29, -12, GRAFIT), (12, 29, GRAFIT), (30, 44, ZOLTY)):
            q = [(-104.8, y0, 71.2), (-104.8, y1, 71.2), (-111.4, y1, 81.1), (-111.4, y0, 81.1)]
            m.plyta(q if newell(q)[0] > 0 else q[::-1], .8, k, .4)
        m.porecz([(-112, -45.4, 82), (-112, 45.4, 82)], 1.8, 5)
        m.porecz([(-130, -45.4, 82), (-130, 45.4, 82)], 1.8, 5)
        for s in (1, -1):
            for a, b, z0, z1, k in ((-134, -124, 48, 64, GRAFIT), (-123, -112, 48, 64, ZOLTY)):
                m.plyta([(a, s*62, z0), (b, s*62, z0), (b, s*62, z1), (a, s*62, z1)][::-s], .8, k, .4)
            m.rura(zaokraglij([(-126, s*50, 76), (-126, s*50, 86), (-122, s*40, 90), (-121, s*37, 90)], 3), 1.5, 10, STAL)
            agregat(m, -118, s*52, 76, 9, 12, 5, s > 0)


def _drobne(m):
    """Schody, mocowania, rury i szafy między urządzeniami (tylko LOD0)."""
    with m.grupa('drobne'):
        m.plyty([(26, -62, ZP), (78, -62, ZP), (78, 62, ZP), (26, 62, ZP)], m.podzial(5), m.podzial(11), POMOST, .3, .3, .12)
        m.plyty([(-14, -60, ZP), (22, -60, ZP), (22, 60, ZP), (-14, 60, ZP)], m.podzial(4), m.podzial(11), lambda i, j: GRAFIT if (i+j) % 3 else POMOST, .3, .3, .12)
        wieza_schodowa(m, 72, 40, ZP, 60, 9, 5, 2)
        wieza_schodowa(m, 74, -38, ZP, 60, 9, 5, 2)
        wieza_schodowa(m, -106, 78, ZP, 76, 9, 5, 4)
        for x, y, dx, dy, dz, k in ((14, 52, 10, 7, 6, 1), (2, 53, 9, 6, 5, 0), (14, -53, 10, 7, 6, 0), (1, -53, 9, 6, 7, 1), (70, 58, 8, 6, 5, 0), (68, -58, 9, 6, 6, 1),
                                 (76, 80, 14, 10, 8, 0), (60, 82, 12, 10, 6, 1), (76, -82, 14, 10, 8, 1), (60, -83, 12, 9, 6, 0)):
            agregat(m, x, y, ZP, dx, dy, dz, k)
        for s in (1, -1):
            # wiązki rur przy nadburciu i pod piecem
            for k in range(4):
                m.rura(zaokraglij([(88, s*(70+k*1.6), ZP+1.4), (40-k*2, s*(70+k*1.6), ZP+1.4), (36-k*2, s*(58+k*1.2), ZP+1.4), (36-k*2, s*(40+k), ZP+1.4), (39-k*1.5, s*20, ZP+3)], 3, 3),
                       (.9, .6, .75, .5)[k], 8, (STAL, CIEMNY, ZOLTY, STAL)[k])
            for x in (84, 72, 60, 48):
                m.pudlo(x-.5, x+.5, min(s*69, s*76), max(s*69, s*76), ZP, ZP+1, GRAFIT)
            for x in (30, 6, -18):
                m.lampa((x, s*61, ZP+13), (0, -s, -.7), 1.4, slup=13)
            m.schody((86, s*86, 46), (96, s*86, 55), 3, (0, 1, 0))
            m.pudlo(96, 108, min(s*70, s*89), max(s*70, s*89), 54, 55, POMOST, dol=True)
