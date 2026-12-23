# Moduły zakładu stałego w stylu Żniwiarza. Każdy na zamkniętym cokole 180 × 130 m, fundament 30 m pod grunt.
from kit import *
from wspolne import *

Z0 = 8.      # wierzch cokołu
LX, LY = 90., 65.


def buduj(nazwa, lod):
    m = Siatka(nazwa, lod)
    (DALEKO if lod == 2 else BLISKO)[nazwa](m)
    return m


def plc(m, q, gr, mat, faza=.35, kier=None):
    """Płyta zwrócona w stronę kier (domyślnie na zewnątrz od osi cokołu)."""
    n = newell(q)
    k = kier or (q[0][0]+q[2][0], q[0][1]+q[2][1], .3*abs(q[0][2]+q[2][2]))
    m.plyta(q if il(n, k) > 0 else q[::-1], gr, mat, faza)


def cokol(m, zolte=(), kolor=ZOLTY):
    """Zamknięty cokół ze ściętymi narożami, przyporami, opaską i barierką."""
    lod = m.lod
    c = 12.
    ob = [(-LX+c, -LY), (LX-c, -LY), (LX, -LY+c), (LX, LY-c), (LX-c, LY), (-LX+c, LY), (-LX, LY-c), (-LX, -LY+c)]
    with m.grupa('cokol'):
        m.wyciag('z', ob, -30, Z0, GRAFIT, .9, pomin=('a',))
        if lod == 2:
            for a, b in ((ob[1], ob[2]), (ob[5], ob[6])):
                m.wielokat([(a[0], a[1], 1.), (b[0], b[1], 1.), (b[0], b[1], Z0+.4), (a[0], a[1], Z0+.4)], kolor)
            return
        for i in range(8):
            a, b = ob[i], ob[(i+1) % 8]
            L = math.dist(a, b)
            n = max(1, round(L/13))
            e = ((b[0]-a[0])/L, (b[1]-a[1])/L)
            w = (e[1], -e[0])
            for j in range(n):
                k = kolor if i % 2 and i in (1, 5) else PASY if (i, j) in zolte else kolor if i % 2 == 0 and j in (1, n-2) else GRAFIT
                if lod and k == GRAFIT:
                    continue
                t0, t1 = L*j/n+.3, L*(j+1)/n-.3
                P = lambda t, z: (a[0]+e[0]*t, a[1]+e[1]*t, z)
                m.plyta([P(t0, .8), P(t1, .8), P(t1, Z0-1), P(t0, Z0-1)], .8, k, .4)
                if lod == 0:
                    m.plyta([P(t0, -8), P(t1, -8), P(t1, .2), P(t0, .2)], .6, GRAFIT, .35)
                    if j:
                        q = P(L*j/n, 0)
                        m.belka_zb((q[0]+w[0]*2., q[1]+w[1]*2., -9), (q[0]+w[0]*.6, q[1]+w[1]*.6, Z0-.6), 2.2, 2., 1.8, 1.6, GRAFIT, .3)
        q = [(x*(1-1.3/LX), y*(1-1.3/LY), Z0) for x, y in ob]
        m.porecz(q, 1.8, 8, zam=True)
        for x, y in ((-LX+7, -LY+7), (LX-7, -LY+7), (LX-7, LY-7), (-LX+7, LY-7)):
            z = 26.
            m.pret((x, y, Z0), (x, y, z), .45, GRAFIT, 5 if lod == 0 else 3)
            if lod == 0:
                m.pudlo(x-1.1, x+1.1, y-1.1, y+1.1, Z0, Z0+2, GRAFIT, .2)
            s, t = (-1 if x > 0 else 1), (-1 if y > 0 else 1)
            m.lampa((x+s*.8, y+t*.4, z), (s*.5, t*.5, -1), 1.7)
            if lod == 0:
                m.lampa((x+s*.2, y+t*1.4, z-1.6), (s*.1, t*1, -1), 1.3)


def nawierzchnia(m, x0, x1, y0, y1, nx, ny, mat=POMOST):
    if m.lod == 0:
        m.plyty([(x0, y0, Z0), (x1, y0, Z0), (x1, y1, Z0), (x0, y1, Z0)], m.podzial(nx, .12), m.podzial(ny, .12), mat, .28, .3, .12)


def hala(m, x0, x1, y0, y1, h, sx=2.5, sy=2.5, kolor=None, moduly=None, dach=True, zaluzje=True, z0=Z0):
    """Pancerna hala: ścięta bryła z podziałem ścian na płyty, żaluzjami, opaską i urządzeniami na dachu."""
    lod = m.lod
    m.sciety(x0, x1, y0, y1, z0, z0+h, sx, sy, GRAFIT, .9)
    kolor = kolor or {}
    boki = {'x+': ((x1, y0), (x1, y1), (-sx, 0), (1, 0)), 'x-': ((x0, y1), (x0, y0), (sx, 0), (-1, 0)),
            'y+': ((x1, y1), (x0, y1), (0, -sy), (0, 1)), 'y-': ((x0, y0), (x1, y0), (0, sy), (0, -1))}
    for nz, (a, b, w, nk) in boki.items():
        L = math.dist(a, b)
        n = max(2, round(L/(moduly or 11)))
        cof = sy if nz[0] == 'x' else sx
        e = ((b[0]-a[0])/L, (b[1]-a[1])/L)

        def P(t, v):
            tt = cof*v+(L-2*cof*v)*t
            return (a[0]+e[0]*tt+w[0]*v, a[1]+e[1]*tt+w[1]*v, z0+h*v)
        ts = m.podzial(n, .2)
        for i in range(n):
            for j, (v0, v1) in enumerate(((.03, .36), (.38, .7), (.72, .97))):
                k = kolor.get((nz, i, j), kolor.get((nz, None, j), GRAFIT))
                if k is None or (lod and k == GRAFIT):
                    continue
                q = [P(ts[i]+.35/L, v0), P(ts[i+1]-.35/L, v0), P(ts[i+1]-.35/L, v1), P(ts[i]+.35/L, v1)]
                q = q if il(newell(q), (nk[0], nk[1], 0)) > 0 else q[::-1]
                if lod == 0 and zaluzje and k == GRAFIT and (i*2+j*3) % 7 == 2:
                    m.zaluzja(q, 8, gl=.7, rama=GRAFIT)
                else:
                    m.plyta(q, .8 if k != GRAFIT else .55, k, .38)
        if lod == 0:
            for i in range(1, n):
                m.belka(dod(P(ts[i], .01), (nk[0]*.5, nk[1]*.5, 0)), dod(P(ts[i], .985), (nk[0]*.5, nk[1]*.5, 0)), 1., 1.3, GRAFIT, 0, konce=False)
    zt = z0+h
    if dach and lod == 0:
        X0, X1, Y0, Y1 = x0+sx, x1-sx, y0+sy, y1-sy
        m.porecz([(X0+.6, Y0+.6, zt), (X1-.6, Y0+.6, zt), (X1-.6, Y1-.6, zt), (X0+.6, Y1-.6, zt)], 1.8, 6, zam=True)
        m.plyty([(X0+2, Y0+2, zt), (X1-2, Y0+2, zt), (X1-2, Y1-2, zt), (X0+2, Y1-2, zt)], m.podzial(max(2, round((X1-X0)/11)), .2),
                m.podzial(max(2, round((Y1-Y0)/11)), .2), GRAFIT, .4, .5, .25)
    return zt


def estakada(m, p, q, w=7., podpory=(), oslona=True, kolor=ZOLTY):
    """Pochyły przenośnik na kratowym moście: pas z gruzem, burty, rolki, osłony, podpory do pokładu."""
    lod = m.lod
    d = ode(q, p)
    s = jed(krz((0, 0, 1), jed(d)))
    m.tasma([p, q], w*.8, wypukl=.9, krok=6)
    for k in (-1, 1):
        a, b = dod(p, raz(s, k*w/2)), dod(q, raz(s, k*w/2))
        m.belka(dod(a, (0, 0, .2)), dod(b, (0, 0, .2)), .8, 2., kolor, .18, konce=lod == 0)
        if lod == 0:
            m.kratownica(dod(a, (0, 0, -2.6)), dod(b, (0, 0, -2.6)), .7, 3.4, max(3, round(dl(d)/5)), GRAFIT, .26, 3)
            c = dod(raz(s, k*1.6), (0, 0, 1.2))
            m.porecz([dod(a, c), dod(b, c)], 1.6, 6)
        else:
            m.belka(dod(a, (0, 0, -3)), dod(b, (0, 0, -3)), .7, 1.4, GRAFIT, konce=False)
    n = max(2, round(dl(d)/4))
    if lod == 0:
        for i in range(n+1):
            c = mie(p, q, i/n)
            m.pret(dod(c, dod(raz(s, -w*.48), (0, 0, -.7))), dod(c, dod(raz(s, w*.48), (0, 0, -.7))), .5, STAL, 5)
        if oslona:
            for i in range(1, n-1, 3):
                a, b = mie(p, q, i/n), mie(p, q, (i+1.7)/n)
                kr = [(-w*.5, .8), (-w*.42, 3.2), (-w*.2, 4.4), (w*.2, 4.4), (w*.42, 3.2), (w*.5, .8)]
                for (u0, h0), (u1, h1) in zip(kr, kr[1:]):
                    f = [dod(a, dod(raz(s, u0), (0, 0, h0))), dod(b, dod(raz(s, u0), (0, 0, h0))), dod(b, dod(raz(s, u1), (0, 0, h1))), dod(a, dod(raz(s, u1), (0, 0, h1)))]
                    n0 = newell(f)
                    sr = dod(raz(s, (u0+u1)/2), (0, 0, (h0+h1)/2-1.))
                    f = f if il(n0, sr) > 0 else f[::-1]
                    m.wielokat([dod(v, raz(newell(f), .12)) for v in f], kolor if abs(u0+u1) < .1 else GRAFIT)
                    m.wielokat(f[::-1], CIEMNY)
    elif oslona:
        for i in (1, 3):
            a, b = mie(p, q, i/5), mie(p, q, (i+.8)/5)
            m.belka(dod(a, (0, 0, 2.6)), dod(b, (0, 0, 2.6)), w*.9, 3.2, kolor, konce=False)
    for t in podpory:
        c = mie(p, q, t)
        if c[2]-4 < Z0+1:
            continue
        for k in (-1, 1):
            m.belka_zb(dod((c[0], c[1], Z0), raz(s, k*w*.75)), dod(c, dod(raz(s, k*w*.45), (0, 0, -3.6))), 1.8, 1.8, 1.4, 1.4, GRAFIT, .2, konce=False)
        if lod == 0:
            h = (c[2]-Z0)*.5+Z0
            m.belka(dod((c[0], c[1], h), raz(s, -w*.62)), dod((c[0], c[1], h), raz(s, w*.62)), 1., 1.2, GRAFIT)
            m.belka(dod((c[0], c[1], Z0+.6), raz(s, -w*.74)), dod((c[0], c[1], h), raz(s, w*.6)), .5, .6, STAL)


# ------------------------------------------------------------------ piec
def z_piec(m):
    lod = m.lod
    n = 32 if lod == 0 else 14
    cokol(m, {(0, 6), (4, 6)})
    X, R, H = 14., 26., 25.
    nawierzchnia(m, -20, 86, -62, 62, 9, 11)
    with m.grupa('piec'):
        zr = Z0+H
        if lod:
            m.obrot((X, 0, Z0), (0, 0, 1), [(R*1.12, 0), (R*1.02, 4), (R*1.02, H*.45), (R*1.08, H*.48), (R*1.08, H*.6), (R*1.04, H), (R*.86, H), (R*.8, H-4), (0, H-4)], n,
                    [GRAFIT, GRAFIT, STAL, ZOLTY, GRAFIT, GRAFIT, ZAR, STOP])
        else:
            m.obrot((X, 0, Z0), (0, 0, 1), [(R*1.14, 0), (R*1.14, 2.4), (R*1.04, 4), (R*1.02, H*.42), (R*1.09, H*.45), (R*1.09, H*.56), (R*1.02, H*.59), (R*1.02, H-4), (R*1.09, H-3.2), (R*1.09, H-.6),
                                            (R*1.05, H), (R*.87, H), (R*.8, H-4), (0, H-4)], n, [GRAFIT, GRAFIT, GRAFIT, STAL, ZOLTY, STAL, GRAFIT, GRAFIT, PASY, GRAFIT, GRAFIT, ZAR, STOP],
                    [0, 90, 0, 60, 0, 60, 0, 0, 0, 127, 0, 0, 0])
            for j in range(24):
                a = 2*PI*(j+.5)/24
                c, s = math.cos(a), math.sin(a)
                P = lambda r, z, d=0.: (X+c*r-s*d, s*r+c*d, Z0+z)
                m.belka_zb(P(R*1.12, 1), P(R*1.06, H-3.4), 1.4, 2.4, 1.1, 1.8, GRAFIT, .2)
                if j % 2:
                    m.wielokat([P(R*1.035, H*.66, 1.5), P(R*1.035, H*.8, 1.5), P(R*1.035, H*.8, -1.5), P(R*1.035, H*.66, -1.5)], ZAR)
                else:
                    m.pret(P(R*1.12, 3.4, 1.9), P(R*1.08, H*.42, 1.9), .5, STAL, 5)
                    m.pret(P(R*1.12, 3.4, -1.9), P(R*1.08, H*.42, -1.9), .5, STAL, 5)
            zz = Z0+H*.5
            m.obrot((X, 0, zz), (0, 0, 1), [(R*1.05, 0), (R*1.28, 0), (R*1.28, .5)], n, [POMOST, ZOLTY])
            m.porecz([(X+R*1.27*math.cos(2*PI*i/20), R*1.27*math.sin(2*PI*i/20), zz+.4) for i in range(20)], 1.8, 9, zam=True)
            for i in range(12):
                c, s = math.cos(2*PI*i/12), math.sin(2*PI*i/12)
                m.belka((X+c*R*1.26, s*R*1.26, zz), (X+c*R*1.1, s*R*1.1, zz-6), .6, .8, GRAFIT, konce=False)
        # rynna spustowa ku linii odlewania
        m.belka((X+R*.86, 0, zr-4.6), (X+R+14, 0, zr-9.6), 8, 3, GRAFIT, .4, maty={2: STOP})
        if lod == 0:
            for s in (-1, 1):
                m.belka((X+R*.86, s*3.6, zr-3.4), (X+R+14, s*3.6, zr-8.4), 1.2, 3., ZOLTY, .25)
            m.belka((X+R+10, 0, Z0), (X+R+10, 0, zr-10.6), 2.4, 5, GRAFIT, .4)
        # trzy elektrody na wysięgniku z masztu
        zm = 62.
        m.pudlo(X-6, X+6, R*1.12+1, R*1.12+11, Z0, zm, GRAFIT, .9)
        m.pudlo(X-4.6, X+4.6, -9, R*1.12+4, zm-9, zm-2, ZOLTY, .8, dol=True)
        for i in range(3):
            a = 2*PI*i/3+.5
            x, y = X+8*math.cos(a), 8*math.sin(a)-1
            if lod:
                m.pret((x, y, zr-4), (x, y, zm+3), 2., CIEMNY, 6)
            else:
                m.obrot((x, y, zr-4), (0, 0, 1), [(1.7, 0), (2., 5), (2., zm-zr-6), (2.9, zm-zr-5.6), (2.9, zm-zr+3), (2., zm-zr+3.4), (2., zm-zr+9), (0, zm-zr+9)], 14,
                        [ZAR, CIEMNY, STAL, STAL, STAL, CIEMNY, CIEMNY], [0, 0, 60, 0, 60, 0, 0])
                m.belka((x, y, zm-5.5), (X, 3, zm-5.5), 2.4, 3, GRAFIT, .3)
                m.rura(splajn([(x, y, zm+3.6), (x, y+2, zm+7), (X+(x-X)*.6, 14, zm+5), (X+(x-X)*.4, 26, zm+1), (X+(x-X)*.4, 32, zm)], 3)[0], .6, 6, CIEMNY)
        if lod == 0:
            for s in (-1, 1):
                q = [(X+s*4.6, -7, zm-8), (X+s*4.6, 26, zm-8), (X+s*4.6, 26, zm-3), (X+s*4.6, -7, zm-3)]
                m.plyta(q if newell(q)[0]*s > 0 else q[::-1], .4, PASY if s > 0 else GRAFIT, .3)
                m.silownik((X+s*3, R*1.12+4, zm-22), (X+s*3, 16, zm-9), 1.1, (None, None), .55)
            plc(m, [(X-4.6, R*1.12+11, 24), (X+4.6, R*1.12+11, 24), (X+4.6, R*1.12+11, 46), (X-4.6, R*1.12+11, 46)], .7, ZOLTY)
            m.drabina((X+6.4, R*1.12+5, Z0), (X+6.4, R*1.12+5, zm), (0, 1, 0))
            m.porecz([(X-5.6, R*1.12+1.6, zm), (X+5.6, R*1.12+1.6, zm), (X+5.6, R*1.12+10.4, zm), (X-5.6, R*1.12+10.4, zm)], 1.7, 5, zam=True)
    with m.grupa('hala'):
        # hala wsadowa z tyłu i skrzydła po bokach
        zt = hala(m, -86, -24, -50, 50, 44, 5, 6, {('x+', 2, 1): ZOLTY, ('x+', 6, 1): ZOLTY, ('x+', None, 2): PASY, ('y+', 0, 1): ZOLTY, ('y-', 5, 1): ZOLTY, ('y+', 1, 1): ZOLTY, ('y-', 4, 1): ZOLTY,
                                                  ('x-', 1, 2): ZOLTY, ('x-', 7, 2): ZOLTY})
        m.sciety(-76, -40, -24, 24, zt, zt+14, 4, 4, ZOLTY, .9, maty={1: GRAFIT})
        if lod == 0:
            for y in (-14, 0, 14):
                m.obrot((-58, y, zt+14), (0, 0, 1), [(4.6, 0), (4.6, 1.6), (3.8, 2.4), (3.8, 5), (4.4, 5.4), (4.4, 6.4), (0, 7.2)], 16, [GRAFIT, GRAFIT, STAL, GRAFIT, GRAFIT, STAL], [0, 90, 0, 60, 0, 0])
            for s in (-1, 1):
                q = [(-68, s*23.4, zt+3), (-48, s*23.4, zt+3), (-49, s*21, zt+11), (-67, s*21, zt+11)]
                m.zaluzja(q if newell(q)[1]*s > 0 else q[::-1], 8, GRAFIT, gl=.7, rama=GRAFIT)
        # przesyp wsadu nad piec
        m.belka_zb((-30, 0, 44), (X-R*.55, 0, zr+7), 15, 11, 11, 7, ZOLTY, .7, konce=lod == 0)
        if lod == 0:
            m.belka_zb((-30, 0, 50.4), (X-R*.6, 0, zr+11.4), 12, 1.4, 9, 1.4, GRAFIT, .3)
            for s in (-1, 1):
                m.belka((-20, s*8.4, Z0), (-17, s*6.4, 39), 1.8, 1.8, GRAFIT, .2)
        for s in (-1, 1):
            hala(m, -22, 40, s*50-9, s*50+9, 15, 1.5, 1.5, {('x+', 0, 1): PASY, ('y+' if s > 0 else 'y-', 1, 1): ZOLTY, ('y+' if s > 0 else 'y-', 4, 1): ZOLTY}, 12)
            if s < 0:
                wentylator(m, 'wentylator_1', (-10, s*50, Z0+15), (0, 0, 1), 6.4, 2.6)
                wentylator(m, 'wentylator_2', (6, s*50, Z0+15), (0, 0, 1), 6.4, 2.6)
        # spaliny: kolektor z hali do kominów
        for s in (-1, 1):
            komin(m, -74, s*(56 if s > 0 else 57), Z0, 112 if s > 0 else 98, 5.4, 4., 14)
            m.rura(zaokraglij([(-52, s*46, 46), (-52, s*56, 46), (-66, s*56, 46), (-74, s*56, 46)], 6, 3) if lod == 0 else [(-52, s*46, 46), (-52, s*56, 46), (-74, s*56, 46)], 2.8, 12 if lod == 0 else 5, STAL)
    with m.grupa('odlew'):
        # linia wlewnic na czole
        x0 = 66.
        forma(m, x0-8, 0, Z0+5, STOP, 9, 66, 7.5)
        for k, y in enumerate((-27, -9, 9, 27)):
            m.pudlo(x0-3, 86, y-6.6, y+6.6, Z0, Z0+2, GRAFIT)
            for i, st in enumerate((STOP, ZAR)):
                forma(m, x0+4+10.4*i, y, Z0+2, st if (k+i) % 3 else ZAR)
        if lod == 0:
            for y in range(-28, 29, 14):
                m.belka((x0-13, y, Z0), (x0-11.6, y, Z0+11), 1.5, 1.8, GRAFIT, .2)
            for s in (-1, 1):
                wieza_schodowa(m, 52, s*36, Z0, Z0+14, 9, 5, 2)
                agregat(m, 72, s*46, Z0, 14, 10, 8, s > 0)
                agregat(m, 56, s*52, Z0, 11, 9, 6, s < 0)
                for k in range(3):
                    m.rura(zaokraglij([(80, s*(54+k*1.6), Z0+1.3), (46, s*(54+k*1.6), Z0+1.3), (43, s*(50+k), Z0+1.3), (43, s*(38+k), Z0+1.3), (36-k, s*27, Z0+4)], 3, 2), (.9, .6, .7)[k], 6, (STAL, CIEMNY, ZOLTY)[k])


# ------------------------------------------------------------------ silosy
def z_silosy(m):
    lod = m.lod
    cokol(m, {(2, 2), (6, 2)})
    nawierzchnia(m, -84, 84, -7, 7, 14, 1)
    nawierzchnia(m, -84, 64, 14, 58, 12, 4, GRAFIT)
    nawierzchnia(m, -84, 64, -58, -14, 12, 4, GRAFIT)
    with m.grupa('silosy'):
        for i in range(4):
            for s in (-1, 1):
                x = -58+34*i
                zbiornik(m, x, s*30, Z0, 76 if (i+(s > 0)) % 2 else 70, 14.2, STAL if (i+(s > 0)) % 3 else GRAFIT, ZOLTY, 22, nogi=6, stoz=8)
    with m.grupa('galeria'):
        # galeria rozdzielcza nad silosami, dźwig kubełkowy na końcu
        z = 88.
        if lod:
            for s in (-1, 1):
                m.belka((-72, s*5, z), (74, s*5, z), 1.2, 6, ZOLTY, konce=False)
            m.tasma([(-74, 0, z-1), (74, 0, z-1)], 8)
            m.belka((-72, 0, z+4.6), (74, 0, z+4.6), 9, 2, GRAFIT, konce=False)
        else:
            m.tasma([(-74, 0, z-1), (74, 0, z-1)], 7, wypukl=.8, krok=8)
            for s in (-1, 1):
                m.kratownica((-72, s*5, z), (74, s*5, z), .9, 6.4, 22, ZOLTY, .36, 4)
                m.porecz([(-72, s*7.4, z-3), (74, s*7.4, z-3)], 1.7, 7)
                m.plyty([(-72, min(s*5.4, s*7.6), z-3), (74, min(s*5.4, s*7.6), z-3), (74, max(s*5.4, s*7.6), z-3), (-72, max(s*5.4, s*7.6), z-3)], m.podzial(16, .1), [0, 1], POMOST, .2, .2, .08)
            for i in range(12):
                x = -68+12.6*i
                m.belka((x, -5.6, z-3.4), (x, 5.6, z-3.4), 1., 1., GRAFIT)
                if i % 3 != 1:
                    kr = [(-5.8, z+3.4), (-5., z+5.6), (-2.6, z+6.8), (2.6, z+6.8), (5., z+5.6), (5.8, z+3.4)]
                    m.wyciag('x', kr, x, x+11.4, GRAFIT if i % 3 else ZOLTY, .25)
        for i in range(4):
            x = -58+34*i
            for s in (-1, 1):
                a, b = (x, s*4, z-3), (x, s*26, 77)
                if lod:
                    m.belka(a, b, 4, 4, GRAFIT, konce=False)
                    continue
                m.belka_zb(a, b, 4.4, 4.4, 3.4, 3.4, GRAFIT, .4)
                m.belka(mie(a, b, .42), mie(a, b, .58), 5.4, 5.4, ZOLTY, .3)
            if lod == 0:
                for s in (-1, 1):
                    m.belka((x+17, s*2, Z0) if i < 3 else (78, s*2, Z0), (x+17, s*4.6, z-3.6) if i < 3 else (78, s*4.6, z-3.6), 1.8, 1.8, GRAFIT, .2)
                for k in range(4):
                    zz = Z0+16*k+4
                    X = x+17 if i < 3 else 78
                    m.belka((X, -2.4, zz), (X, 3.4, zz+15), .5, .6, STAL)
                    m.belka((X, 2.4, zz), (X, -3.4, zz+15), .5, .6, STAL)
            elif i < 3:
                m.belka((x+17, 0, Z0), (x+17, 0, z-3), 2, 5, GRAFIT, konce=False)
        # wieża podnośnika
        hala(m, -88, -72, -9, 9, 92, 1.5, 1.5, {('x-', 0, 1): ZOLTY, ('y+', 0, 2): ZOLTY, ('y-', 1, 2): ZOLTY, ('y+', 1, 0): PASY, ('y-', 0, 0): PASY}, 9)
        if lod == 0:
            m.pudlo(-84, -76, -5, 5, 100, 106, ZOLTY, .6)
            m.obrot((-80, 0, 106), (0, 0, 1), [(2.4, 0), (2.4, 2), (1.4, 2.6), (0, 2.6)], 12, [GRAFIT, GRAFIT, STAL], [0, 90, 0])
            m.pret((-86, 6, 100), (-86, 6, 116), .25, STAL, 4)
            m.pudlo(-86.5, -85.5, 5.5, 6.5, 116, 117, CZUJNIK, dol=True)
        else:
            m.pudlo(-84, -76, -5, 5, 100, 106, ZOLTY)
    with m.grupa('przy'):
        # zbiorniki kuliste i sprężarki na czole
        for s in (-1, 1):
            c, r = (77, s*47, Z0+13.5), 9.4
            if lod:
                m.obrot(c, (0, 0, 1), [(0, -r), (r*.8, -r*.6), (r, 0), (r*.8, r*.6), (0, r)], 10, STAL)
            else:
                k = 9
                m.obrot(c, (0, 0, 1), [(r*math.sin(PI*i/k), -r*math.cos(PI*i/k)) for i in range(k+1)], 20, [STAL]*(k//2)+[ZOLTY]+[STAL]*(k-k//2-1))
                for i in range(8):
                    a = 2*PI*i/8
                    m.belka((c[0]+r*1.02*math.cos(a), c[1]+r*1.02*math.sin(a), Z0), (c[0]+r*.98*math.cos(a), c[1]+r*.98*math.sin(a), c[2]+1), .9, .9, GRAFIT)
                m.obrot((c[0], c[1], c[2]+r-.2), (0, 0, 1), [(2, 0), (2, 1.2), (0, 1.4)], 10, [GRAFIT, STAL])
                m.porecz([(c[0]+3.4*math.cos(2*PI*i/8), c[1]+3.4*math.sin(2*PI*i/8), c[2]+r-.8) for i in range(8)], 1.6, 9, zam=True)
                m.rura(zaokraglij([(c[0], c[1], c[2]+r+1), (c[0], c[1], c[2]+r+4), (c[0]-6, c[1]-s*10, c[2]+r+4), (c[0]-8, c[1]-s*13, Z0+2)], 2.5, 3), .8, 7, STAL)
        for x, y, k in ((78, 22, 1), (78, 6, 0), (78, -10, 1), (78, -25, 0)):
            agregat(m, x, y, Z0, 13, 11, 8, k)
        # rurociągi zbiorcze między silosami
        for i, (y, z, r, k) in enumerate(((9.6, Z0+3, 1.6, STAL), (-9.6, Z0+3, 1.6, STAL), (10, Z0+7, 1., ZOLTY), (-10, Z0+7, 1., CIEMNY))):
            m.rura([(-70, y, z), (66, y, z)], r, 9 if lod == 0 else 3, k)
            if lod == 0:
                for x in range(-60, 61, 24):
                    kolnierz_rury(m, (x, y, z), (1, 0, 0), r, GRAFIT, 9)
        if lod == 0:
            for x in range(-66, 67, 12):
                for s in (-1, 1):
                    m.pudlo(x-.6, x+.6, s*9.8-2, s*9.8+2, Z0, Z0+1.4, GRAFIT)
                    m.pudlo(x-.4, x+.4, s*12.2-.4, s*12.2+.4, Z0, Z0+8, GRAFIT)
                    m.pudlo(x-.4, x+.4, min(s*8, s*12.6), max(s*8, s*12.6), Z0+5, Z0+5.8, GRAFIT, dol=True)
            for i in range(4):
                for s in (-1, 1):
                    x = -58+34*i
                    # zasuwy pod lejami i króćce
                    m.obrot((x, s*30, Z0+1.6), (0, 0, 1), [(3, 0), (3, 1.4), (4.4, 1.6), (4.4, 2.4), (3.6, 2.6)], 12, [STAL, STAL, ZOLTY, STAL], [0, 0, 60, 0])
                    m.rura(zaokraglij([(x, s*30, Z0+2), (x, s*18, Z0+2), (x, s*10, Z0+3)], 2, 2), 1.1, 8, STAL)
                    m.lampa((x+17, s*56, Z0+12), (0, -s, -.6), 1.4, slup=12) if i < 3 else None


# ------------------------------------------------------------------ kruszarnia
def _halda(m, cx, cy, r, h, mat, ziarno):
    """Hałda pokruszonego betonu albo złomu: poszarpany stożek i luźne kawałki."""
    if m.lod:
        m.obrot((cx, cy, Z0), (0, 0, 1), [(r, 0), (r*.62, h*.42), (r*.24, h*.84), (0, h)], 11, mat)
        return
    los = random.Random(ziarno)
    n, war = 24, 7
    W = []
    for k in range(war):
        t = k/war
        q = r*(1-t)**1.12
        W.append([(cx+(q+los.uniform(-.9, .9)*(1-t*.6))*math.cos(2*PI*(i+.5*(k % 2))/n), cy+(q+los.uniform(-.9, .9)*(1-t*.6))*math.sin(2*PI*(i+.5*(k % 2))/n),
                   Z0+(h*t+los.uniform(-.8, .8) if k else 0)) for i in range(n)])
    for k, (a, b) in enumerate(zip(W, W[1:])):
        for i in range(n):
            j = (i+1) % n
            if k % 2:
                m.wielokat([a[i], a[j], b[j]], mat)
                m.wielokat([a[i], b[j], b[i]], mat)
            else:
                m.wielokat([a[i], a[j], b[i]], mat)
                m.wielokat([a[j], b[j], b[i]], mat)
    for i in range(n):
        m.wielokat([W[-1][i], W[-1][(i+1) % n], (cx, cy, Z0+h)], mat)
    for i in range(95):
        a, q = los.uniform(0, 2*PI), r*math.sqrt(los.uniform(.02, 1.25))
        k = los.random()**2
        d = [.5+2.2*k, .4+1.3*k, .25+.7*k] if mat == BETON else [1.2+3.6*k, .3, .3]
        z = Z0+max(.2, h*(1-(q/r)**.9))+.2
        with m.uklad((cx+q*math.cos(a), cy+q*math.sin(a), z), obrz=los.uniform(0, 180), obrx=los.uniform(-35, 35), obry=los.uniform(-35, 35)):
            m.pudlo(-d[0], d[0], -d[1], d[1], -d[2], d[2], mat, dol=q > r)


def z_kruszarnia(m):
    lod = m.lod
    cokol(m, {(0, 3), (4, 3), (6, 4)})
    nawierzchnia(m, -84, -20, -60, 60, 6, 10)
    nawierzchnia(m, -19, 84, -34, 34, 9, 6, lambda i, j: GRAFIT if (i*3+j) % 4 else POMOST)
    nawierzchnia(m, -19, 48, 35, 60, 6, 2, GRAFIT)
    nawierzchnia(m, -19, 48, -60, -35, 6, 2, GRAFIT)
    X = -52.
    with m.grupa('kosz'):
        # kosz zasypowy: cztery skośne ściany, wewnątrz ciemne, na słupach
        zg, zd, a, b = 52., 30., 27., 13.
        for (sx, sy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if sx:
                q = [(X+sx*b, -b, zd), (X+sx*b, b, zd), (X+sx*a, a+3, zg), (X+sx*a, -a-3, zg)]
                w = (sx, 0, -.4)
            else:
                q = [(X-b, sy*b, zd), (X+b, sy*b, zd), (X+a, sy*(a+3), zg), (X-a, sy*(a+3), zg)]
                w = (0, sy, -.4)
            q = q if il(newell(q), w) > 0 else q[::-1]
            m.wielokat(q, GRAFIT)
            n = newell(q)
            m.wielokat([ode(p, raz(n, 1.)) for p in q][::-1], CIEMNY if lod else STAL)
            if lod == 0:
                # żebra i płyty zewnętrzne
                d0, d1 = (q[0], q[1]) if q[0][2] < q[2][2] else (q[2], q[3])
                g0, g1 = (q[3], q[2]) if q[0][2] < q[2][2] else (q[1], q[0])
                for i in range(5):
                    t = i/4
                    m.belka(dod(mie(d0, d1, t), raz(n, .7)), dod(mie(g0, g1, t), raz(n, .7)), 1.3, 1.8, GRAFIT, .25)
                for i in range(4):
                    P = lambda u, v: mie(mie(d0, d1, u), mie(g0, g1, u), v)
                    f = [P((i+.12)/4, .1), P((i+.88)/4, .1), P((i+.88)/4, .55), P((i+.12)/4, .55)]
                    m.plyta(f if il(newell(f), n) > 0 else f[::-1], .5, GRAFIT, .3)
                    f = [P((i+.12)/4, .6), P((i+.88)/4, .6), P((i+.88)/4, .94), P((i+.12)/4, .94)]
                    m.plyta(f if il(newell(f), n) > 0 else f[::-1], .6, ZOLTY if i in (1, 2) else GRAFIT, .3)
        for s in (-1, 1):
            m.belka((X-a-1.2, s*(a+3.4), zg), (X+a+1.2, s*(a+3.4), zg), 2.6, 3, PASY, .4, konce=lod == 0)
            m.belka((X+s*(a+.4), -a-3.4, zg), (X+s*(a+.4), a+3.4, zg), 2.6, 3, ZOLTY, .4, konce=lod == 0)
        # gruz w koszu
        zz = 41.
        r = b+(a-b)*(zz-zd)/(zg-zd)-1
        if lod:
            m.wielokat([(X-r, -r-1, zz), (X+r, -r-1, zz), (X+r, r+1, zz), (X-r, r+1, zz)], BETON)
        else:
            los = random.Random(11)
            k = 7
            H = [[zz-4+5*math.exp(-((i-3)**2+(j-3.4)**2)/6)+los.uniform(-1, 1) for j in range(k+1)] for i in range(k+1)]
            for i in range(k):
                for j in range(k):
                    V = lambda u, v: (X-r+2*r*u/k, -r-1+(2*r+2)*v/k, H[u][v])
                    m.wielokat([V(i, j), V(i+1, j), V(i+1, j+1)], BETON)
                    m.wielokat([V(i, j), V(i+1, j+1), V(i, j+1)], BETON)
            for i in range(26):
                x, y = los.uniform(-r+2, r-2), los.uniform(-r+1, r-1)
                d = [los.uniform(1.2, 4), los.uniform(.8, 2.6), los.uniform(.5, 1.6)]
                with m.uklad((X+x, y, zz-1.6+3*math.exp(-(x*x+y*y)/120)), obrz=los.uniform(0, 180), obrx=los.uniform(-40, 40), obry=los.uniform(-40, 40)):
                    m.pudlo(-d[0], d[0], -d[1], d[1], -d[2], d[2], BETON, dol=True)
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.belka_zb((X+sx*24, sy*25, Z0), (X+sx*20, sy*21, 40), 4, 4, 3, 3, GRAFIT if lod == 0 else ZOLTY, .5, konce=lod == 0)
                if lod == 0:
                    m.pudlo(X+sx*24-3.4, X+sx*24+3.4, sy*25-3.4, sy*25+3.4, Z0, Z0+2.6, GRAFIT, .4)
                    m.belka((X+sx*23.4, sy*24, 16), (X+sx*14, sy*14, 30), 2, 2.4, ZOLTY, .3)
            if lod == 0:
                m.belka((X+sx*22.6, -23, 24), (X+sx*22.6, 23, 24), 1.8, 2.4, GRAFIT, .3)
        # kruszarka walcowa pod koszem (walce widać przez okno w obudowie)
        m.pudlo(X-16, X+16, -13, 13, 12, 31, GRAFIT, .8, dol=True, pomin=(1,))
        m.wielokat([(X+10, -12, 13), (X+10, 12, 13), (X+10, 12, 30), (X+10, -12, 30)], CIEMNY)
        for i, z in enumerate((17.4, 26.)):
            walec_zebaty(m, f'walec_{i+1}', (X+13.4, (11.4, -11.4)[i], z), (X+13.4, (-11.4, 11.4)[i], z), 3.2, 1.5, 9, 7, .4*i, .5)
        if lod == 0:
            for y in (-13, 13):
                m.belka((X+16.4, y*.94, 12), (X+16.4, y*.94, 31), 1.6, 2., ZOLTY, .3)
            m.belka((X+16.6, -13, 31), (X+16.6, 13, 31), 2, 2.4, PASY, .3)
            for s in (-1, 1):
                for i, z in enumerate((17.4, 26.)):
                    m.tarcza_osi((X+13.4, s*13, z), (0, s, 0), 3.4, 1.8, 14, STAL, GRAFIT, 6)
                m.walec((X+2, s*14.6, 21), (X+2, s*21, 21), 3, 14, ZOLTY, faza=.4, mat_k=GRAFIT)
                m.pudlo(X-3, X+7, s*17-4, s*17+4, 14, 18, GRAFIT, .4)
                m.belka((X+2, s*17, Z0), (X+2, s*17, 14), 3, 4, GRAFIT)
    with m.grupa('estakady'):
        estakada(m, (X+14, 0, 11.4), (34, 0, 60), 9, (.32, .62, .9))
        # wieża sit
        zt = hala(m, 24, 56, -17, 17, 46, 2.5, 2.5, {('x+', 1, 1): ZOLTY, ('y+', 1, 1): ZOLTY, ('y-', 1, 1): ZOLTY, ('y+', 0, 0): PASY, ('y-', 2, 0): PASY, ('x+', None, 2): ZOLTY}, 11)
        m.sciety(29, 52, -12, 12, zt, zt+12, 3, 3, GRAFIT if lod == 0 else ZOLTY, .8)
        if lod == 0:
            for s in (-1, 1):
                q = [(31, s*12, zt+2), (49, s*12, zt+2), (48, s*9.6, zt+10), (32, s*9.6, zt+10)]
                m.plyta(q if newell(q)[1]*s > 0 else q[::-1], .7, ZOLTY, .4)
            wentylator(m, 'wentylator_1', (40, 0, zt+12), (0, 0, 1), 6, 2.4)
            for y in (-12, 0, 12):
                m.lampa((57, y, zt-3), (1, 0, -1), 1.5)
        else:
            wentylator(m, 'wentylator_1', (40, 0, zt+12), (0, 0, 1), 6, 2.4)
        # zjazdy na hałdy: beton i złom
        for s, k in ((1, BETON), (-1, WLEWEK)):
            estakada(m, (50, s*16, 40), (62, s*47, 27), 6.4, (.5,), oslona=False)
            c = (66, s*50)
            _halda(m, c[0], c[1], 15.5, 13., BETON if s > 0 else STAL, 3+s)
            # mur oporowy hałdy
            for q0, q1 in (((50, s*61.4), (82, s*61.4)), ((83, s*36), (83, s*60))):
                m.belka((*q0, Z0+3), (*q1, Z0+3), 1.6, 6, GRAFIT, .3)
                if lod == 0:
                    m.belka((*q0, Z0+6.4), (*q1, Z0+6.4), 2., 1., PASY, .15)
    with m.grupa('przy'):
        for x, y, dx, dy, dz, k in ((-6, 32, 16, 12, 9, 1), (-6, -32, 16, 12, 9, 0), (12, 44, 12, 12, 7, 0), (12, -44, 12, 12, 7, 1), (-78, 0, 12, 14, 9, 0)):
            agregat(m, x, y, Z0, dx, dy, dz, k)
        for s in (-1, 1):
            m.rura(zaokraglij([(-6, s*32, Z0+9), (-6, s*32, Z0+15), (14, s*20, Z0+15), (26, s*14, Z0+15)], 4, 3) if lod == 0 else [(-6, s*32, Z0+9), (-6, s*32, Z0+15), (26, s*14, Z0+15)], 1.8, 9 if lod == 0 else 4, STAL)
        zbiornik(m, 4, 56, Z0, 34, 6, STAL, ZOLTY, 14, nogi=3, stoz=3)
        zbiornik(m, 4, -56, Z0, 34, 6, STAL, ZOLTY, 14, nogi=3, stoz=3)
        if lod == 0:
            wieza_schodowa(m, 20, 20.5, Z0, zt, 9, 5, 6)
            wieza_schodowa(m, X-26, -34, Z0, zg, 9, 5, 6)
            for s in (-1, 1):
                m.rura(zaokraglij([(X+2, s*21, 21), (X+2, s*28, 21), (X+2, s*34, Z0+2), (-14, s*34, Z0+2)], 3, 3), .7, 7, CIEMNY)
                m.lampa((X+a+1, s*20, zg+3), (-1, -s*.4, -1), 1.6, slup=3)
                m.lampa((-20, s*58, Z0+16), (0, -s, -.7), 1.6, slup=16)


# ------------------------------------------------------------------ skład
def z_sklad(m):
    lod = m.lod
    cokol(m, {(0, 2), (4, 2), (0, 9), (4, 9)})
    nawierzchnia(m, -84, 84, -48, 48, 12, 8, GRAFIT)
    Yb, X, ZG = 56., 22., 58.
    with m.grupa('stosy'):
        los = random.Random(21)
        for i in range(6):
            x = -72+27*i
            for j, y in enumerate((-36, -12, 12, 36)):
                bet = (j == 3) or (j == 0 and i > 2)
                if (i, j) in ((3, 1), (4, 2)):
                    continue
                w = los.choice((3, 4, 5, 6)) if not bet else los.choice((1, 2, 3))
                if bet:
                    for u in range(2):
                        for v in range(2):
                            ww = max(1, w-(1 if (u+v+i) % 3 == 0 else 0))
                            for k in range(ww):
                                r = los.uniform(-.25, .25) if lod == 0 else 0
                                if lod and k:
                                    continue
                                h = 6.6 if lod == 0 else 6.7*ww
                                m.pudlo(x-9.6+10*u+r, x-.6+10*u+r, y-9+9.4*v-r, y-.4+9.4*v-r, Z0+.4+6.7*k, Z0+.4+6.7*k+h, BETON, .35 if k == ww-1 else 0)
                    continue
                if lod:
                    m.pudlo(x-11, x+11, y-8.4, y+8.4, Z0+.4, Z0+.4+2.7*w, WLEWEK)
                    continue
                for k in range(w):
                    z = Z0+.9+2.7*k
                    ost = k == w-1
                    # warstwy na krzyż: co druga leży w poprzek
                    if k % 2 == 0:
                        for u in range(5):
                            d = los.uniform(-.3, .3)
                            yy = y-7+3.5*u
                            if ost or u in (0, 4):
                                m.pudlo(x-11+d, x+11+d, yy-1.6, yy+1.6, z, z+2.4, WLEWEK, .25 if ost else 0)
                    else:
                        for u in range(6):
                            d = los.uniform(-.3, .3)
                            xx = x-9.2+3.68*u
                            m.pudlo(xx-1.6, xx+1.6, y-8.6+d, y+8.6+d, z, z+2.4, WLEWEK, .25 if ost else 0) if ost or u in (0, 5) else None
                for u in (-7, 7):
                    m.pudlo(x+u-.5, x+u+.5, y-8.4, y+8.4, Z0+.3, Z0+.9, CIEMNY)
    with m.grupa('suwnica'):
        for s in (1, -1):
            # tory na podmurówce i nogi z kratownicą
            m.pudlo(-86, 86, s*Yb-2.4, s*Yb+2.4, Z0, Z0+2.4, GRAFIT, .4)
            for d in (-1, 1):
                m.belka_zb((X+d*14, s*Yb, Z0+7), (X+d*6, s*Yb, ZG-7), 4.6, 5, 5, 6.6, ZOLTY, .6, konce=lod == 0)
            m.pudlo(X-19, X+19, s*Yb-3, s*Yb+3, Z0+3.2, Z0+8, GRAFIT, .6)
            m.pudlo(X-10, X+10, s*Yb-2.4, s*Yb+2.4, Z0+26, Z0+29.6, ZOLTY, .4, dol=True)
            if lod:
                continue
            m.pudlo(-86, 86, s*Yb-.5, s*Yb+.5, Z0+2.4, Z0+3.2, STAL)
            for i in range(12):
                m.pudlo(-84+15*i, -81.4+15*i, s*Yb-3.6, s*Yb+3.6, Z0, Z0+1.6, GRAFIT)
            for x in (-15, -8, 8, 15):
                m.obrot((X+x, s*(Yb+2.2), Z0+4.4), (0, s, 0), [(2.3, 0), (2.3, 1.2), (1., 1.4), (0, 2.)], 12, [CIEMNY, STAL, GRAFIT], [40, 0, 0])
            for d in (-1, 1):
                a, b = (X+d*13, s*(Yb+2.6), Z0+10), (X+d*7, s*(Yb+3.1), ZG-11)
                m.belka(mie(a, b, .06), mie(a, b, .46), 2.8, .6, GRAFIT, .15)
                m.belka(mie(a, b, .54), mie(a, b, .94), 2.8, .6, GRAFIT, .15)
                m.plyta([(X+d*13-4, s*(Yb+3), Z0+4), (X+d*13+4, s*(Yb+3), Z0+4), (X+d*13+4, s*(Yb+3), Z0+7.2), (X+d*13-4, s*(Yb+3), Z0+7.2)][::-s], .3, PASY, .2)
            m.belka((X-10, s*Yb, Z0+28), (X+10, s*Yb, Z0+9), .9, 1.1, STAL)
            m.belka((X+10, s*Yb, Z0+28), (X-10, s*Yb, Z0+9), .9, 1.1, STAL)
            m.drabina((X+9.6, s*(Yb+2.8), Z0+8), (X+7, s*(Yb+3.4), ZG), (1, 0, 0))
        for d in (-1, 1):
            if lod:
                m.pudlo(X+d*7-2, X+d*7+2, -Yb-5, Yb+5, ZG-7, ZG, ZOLTY, dol=True)
            else:
                # dźwigar: pasy skrzynkowe z ażurowym środkiem
                x = X+d*7
                m.pudlo(x-2, x+2, -Yb-5, Yb+5, ZG-2, ZG, ZOLTY, .4, dol=True)
                m.pudlo(x-2, x+2, -Yb-5, Yb+5, ZG-8, ZG-6.2, ZOLTY, .4, dol=True)
                k = 14
                for i in range(k):
                    y0, y1 = -Yb-4+(2*Yb+8)*i/k, -Yb-4+(2*Yb+8)*(i+1)/k
                    m.belka((x, y0, ZG-6.2 if i % 2 else ZG-2), (x, y1, ZG-2 if i % 2 else ZG-6.2), 2.4, 1., ZOLTY, konce=False)
                    m.belka((x, y1, ZG-6.4), (x, y1, ZG-1.8), 2., .8, GRAFIT, konce=False)
                m.pudlo(x-.4, x+.4, -Yb-4, Yb+4, ZG, ZG+.7, STAL)
                m.porecz([(X+d*9.4, -Yb-4.5, ZG), (X+d*9.4, Yb+4.5, ZG)], 1.8, 7)
        for s in (1, -1):
            m.pudlo(X-9.4, X+9.4, s*(Yb+3)-2, s*(Yb+3)+2, ZG-7, ZG-1, GRAFIT, .5, dol=lod == 0)
        # wózek, liny i chwytak z wiązką
        yw = -12.
        m.sciety(X-9.4, X+9.4, yw-8, yw+8, ZG+.8, ZG+7, 1.6, 1.4, GRAFIT, .6)
        zc = 33.
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.pret((X+sx*3, yw+sy*5, ZG+1), (X+sx*3, yw+sy*5, zc+3), .2 if lod == 0 else .5, STAL, 3)
        if lod == 0:
            m.walec((X-3.4, yw-5.4, ZG+3), (X-3.4, yw+5.4, ZG+3), 1.7, 12, STAL, faza=.2)
            agregat(m, X+4, yw, ZG+7, 7, 7, 3, True)
            for s in (-1, 1):
                m.lampa((X+s*8, yw+7.4, ZG-.6), (0, .3, -1), 1.4)
        m.pudlo(X-5, X+5, yw-6.6, yw+6.6, zc+1.4, zc+4, ZOLTY, .5, dol=True)
        cz = m.czesc('chwytak', 'chwytak', [((X, yw, zc), (0, 0, 1))])
        with m.ogniwo(cz, 1):
            if lod == 0:
                m.obrot((X, yw, zc-1.4), (0, 0, 1), [(0, 0), (4, 0), (4, 2.8)], 14, [GRAFIT, STAL], [0, 60])
            m.pudlo(X-11, X+11, yw-3, yw+3, zc-3.6, zc-1.2, GRAFIT, .5, dol=True)
            for u in (-8.4, 0, 8.4):
                for s in (-1, 1):
                    if lod:
                        m.belka((X+u, yw+s*8.6, zc-2.6), (X+u, yw+s*8.2, zc-11), 1.6, 1.6, ZOLTY, konce=False) if u else None
                        continue
                    m.belka((X+u, yw, zc-2.4), (X+u, yw+s*8.8, zc-2.8), 2., 2., ZOLTY, .3)
                    m.belka_zb((X+u, yw+s*8.8, zc-1.8), (X+u, yw+s*8.9, zc-10.6), 1.7, 1.9, 1.4, 1.5, GRAFIT, .25)
                    m.belka_zb((X+u, yw+s*9.2, zc-10.6), (X+u, yw+s*6.4, zc-11.4), 1.4, 1.2, 1.2, .8, STAL)
                    m.silownik((X+u, yw+s*2, zc-.8), (X+u, yw+s*8., zc-4.6), .45, (None, None), .5, n=6)
            if lod:
                m.pudlo(X-11, X+11, yw-7.6, yw+7.6, zc-10.2, zc-4.8, WLEWEK, dol=True)
            else:
                for k in range(2):
                    for u in range(4):
                        m.pudlo(X-11, X+11, yw-7.4+3.8*u, yw-4+3.8*u, zc-10+2.6*k, zc-7.6+2.6*k, WLEWEK, .25, dol=k == 0)
    with m.grupa('przy'):
        # pas rolkowy przy krawędzi i sterownia
        m.pudlo(-86, 20, 44.6, 52.4, Z0, Z0+3, GRAFIT, .3) if lod == 0 else None
        y = 48.5
        if lod:
            m.pudlo(-86, 6, y-4, y+4, Z0, Z0+4, STAL, maty={'a': ZOLTY, 'b': ZOLTY})
        else:
            walki(m, -84, 4, y-3.2, y+3.2, Z0+3.6, Z0+3.6, 2.6, .8, 7)
            for w in (-1, 1):
                m.pudlo(-86, 6, y+w*3.8-.4, y+w*3.8+.4, Z0+3, Z0+5, ZOLTY, .15)
            for x in (-74, -52, -38, -12):
                for u in range(2):
                    m.pudlo(x-5, x+5, y-2.9+3*u, y-.1+3*u, Z0+4.5, Z0+6.6, WLEWEK, .25)
        zt = hala(m, 62, 86, 34, 60, 20, 1.5, 1.5, {('x-', 0, 1): ZOLTY, ('y-', 1, 1): ZOLTY, ('x+', 1, 1): PASY}, 10)
        if lod == 0:
            m.kratownica((80, 54, zt), (80, 54, zt+30), 3, 3, 8, ZOLTY, .26)
            m.pudlo(77.6, 82.4, 51.6, 56.4, zt+30, zt+30.8, POMOST, dol=True)
            m.obrot((80, 54, zt+30.8), (0, 0, 1), [(1.6, 0), (3., .8), (3., 2.6), (0, 3.4)], 12, [GRAFIT, CZUJNIK, GRAFIT])
            agregat(m, 70, 44, zt, 9, 8, 4, True)
        else:
            m.pret((80, 54, zt), (80, 54, zt+33), 1.2, ZOLTY, 3)


# ------------------------------------------------------------------ chłodnie
def z_chlodnie(m):
    lod = m.lod
    cokol(m, {(0, 5), (4, 5), (2, 3)})
    nawierzchnia(m, -84, 84, -10, 10, 14, 2)
    with m.grupa('komory'):
        k = 0
        for s in (-1, 1):
            for i in range(4):
                x, y = -58+31*i, s*27
                k += 1
                z1 = Z0+24
                # komora: dolny wlot z żaluzjami, górą pierścień wentylatora
                m.sciety(x-14, x+14, y-13, y+13, Z0+7, z1, 1.2, 1.2, GRAFIT, .8, dol=lod == 0)
                if lod == 0:
                    for sx in (-1, 1):
                        for sy in (-1, 1):
                            m.belka((x+sx*12.6, y+sy*11.6, Z0), (x+sx*12.6, y+sy*11.6, Z0+7.4), 1.8, 1.8, GRAFIT, .2)
                    m.pudlo(x-11, x+11, y-10, y+10, Z0, Z0+2.4, GRAFIT, .4)
                    for w in (-1, 1):
                        q = [(x-11.6, y+w*12.8, Z0+9), (x+11.6, y+w*12.8, Z0+9), (x+11.2, y+w*12.2, Z0+18.4), (x-11.2, y+w*12.2, Z0+18.4)]
                        m.zaluzja(q if newell(q)[1]*w > 0 else q[::-1], 10, STAL, gl=.9, rama=GRAFIT)
                        q = [(x-11.6, y+w*12.2, Z0+19.2), (x+11.6, y+w*12.2, Z0+19.2), (x+11.4, y+w*11.9, Z0+23), (x-11.4, y+w*11.9, Z0+23)]
                        m.plyta(q if newell(q)[1]*w > 0 else q[::-1], .6, ZOLTY if i in (0, 3) else PASY if i == 1 else GRAFIT, .35)
                    m.porecz([(x-12.4, y-11.4, z1), (x+12.4, y-11.4, z1), (x+12.4, y+11.4, z1), (x-12.4, y+11.4, z1)], 1.8, 6, zam=True)
                    # odnoga z kolektora
                    m.rura(zaokraglij([(x, s*8.4, Z0+16), (x, s*14.6, Z0+16)], 1, 2), 2.2, 10, STAL)
                    kolnierz_rury(m, (x, s*12.4, Z0+16), (0, s, 0), 2.2, GRAFIT, 10)
                else:
                    m.pudlo(x-11, x+11, y-10, y+10, Z0, Z0+7, CIEMNY, pomin=(2,))
                    for w in (-1, 1):
                        q = [(x-13, y+w*13.4, Z0+9), (x+13, y+w*13.4, Z0+9), (x+13, y+w*12.9, Z0+18), (x-13, y+w*12.9, Z0+18)]
                        m.wielokat(q if newell(q)[1]*w > 0 else q[::-1], STAL)
                        if i in (0, 3):
                            q = [(x-13, y+w*13.1, Z0+19.2), (x+13, y+w*13.1, Z0+19.2), (x+13, y+w*12.7, Z0+23), (x-13, y+w*12.7, Z0+23)]
                            m.wielokat(q if newell(q)[1]*w > 0 else q[::-1], ZOLTY)
                    m.belka((x, s*8, Z0+16), (x, s*15, Z0+16), 4, 4, STAL, konce=False)
                wentylator(m, f'wentylator_{k}', (x, y, z1), (0, 0, 1), 9.6, 4.4, 7)
    with m.grupa('rury'):
        # dwa kolektory na podporach wzdłuż osi
        for s, z in ((-1, Z0+16), (1, Z0+16)):
            m.rura(zaokraglij([(-76, s*5.4, Z0+2), (-76, s*5.4, z), (56, s*5.4, z), (66, s*5.4, z), (66, s*5.4, Z0+5)], 7, 4) if lod == 0 else
                   [(-76, s*5.4, Z0+2), (-76, s*5.4, z), (66, s*5.4, z), (66, s*5.4, Z0+5)], 3.6, 14 if lod == 0 else 6, STAL)
            for x in (-66, -40, -14, 12, 38):
                kolnierz_rury(m, (x, s*5.4, z), (1, 0, 0), 3.6, GRAFIT, 14)
        for x in range(-64, 60, 21):
            for s in (-1, 1):
                m.belka((x+6, s*9.8, Z0), (x+6, s*9.8, Z0+20.4), 1.6, 1.6, GRAFIT, .2 if lod == 0 else 0, konce=False)
            m.belka((x+6, -10.6, Z0+11.4), (x+6, 10.6, Z0+11.4), 1.6, 1.8, ZOLTY, .25, konce=lod == 0)
            if lod == 0:
                m.belka((x+6, -10.6, Z0+20.6), (x+6, 10.6, Z0+20.6), 1.4, 1.4, ZOLTY, .2)
        if lod == 0:
            m.plyty([(-70, -1.6, Z0+20), (58, -1.6, Z0+20), (58, 1.6, Z0+20), (-70, 1.6, Z0+20)], m.podzial(16, .1), [0, 1], POMOST, .2, .2, .08)
            for y in (-1.6, 1.6):
                m.porecz([(-70, y, Z0+20.2), (58, y, Z0+20.2)], 1.7, 8)
            wieza_schodowa(m, -80, 0, Z0, Z0+20, 8, 4.4, 3)
    with m.grupa('radiatory'):
        # skośne chłodnice na dłuższych krawędziach
        for s in (-1, 1):
            for i in range(5):
                radiator(m, (-64+25.4*i, s*61.6, Z0+1.5), 23, 20, 22, s, 13)
                if lod == 0:
                    for u in (-8, 8):
                        m.belka((-64+25.4*i+u, s*46, Z0), (-64+25.4*i+u, s*55.4, Z0+16), 1.2, 1.4, GRAFIT, konce=False)
    with m.grupa('kominy'):
        for y, h, r in ((-34, 92, 5.4), (0, 108, 6.2), (34, 92, 5.4)):
            komin(m, 78, y, Z0, h, r, r*.76, 14)
        for s in (-1, 1):
            m.rura([(49, s*27, Z0+17), (66, s*30, Z0+17), (78, s*34, Z0+17)], 2.6, 10 if lod == 0 else 4, STAL)
            agregat(m, 70, s*14, Z0, 12, 12, 9, s > 0)
            agregat(m, 74, s*52, Z0, 14, 9, 7, s < 0)


# ------------------------------------------------------------------ poziom najdalszy
def _d_piec(m):
    cokol(m)
    X, R, H = 14., 26., 25.
    m.obrot((X, 0, Z0), (0, 0, 1), [(R*1.05, 0), (R*1.05, H)], 9, GRAFIT)
    m.wielokat([(X+R*1.05*math.cos(2*PI*i/9), R*1.05*math.sin(2*PI*i/9), Z0+H) for i in range(9)], STOP)
    m.pudlo(X-6, X+6, 30, 40, Z0, 62, GRAFIT)
    m.pudlo(X-4.6, X+4.6, -9, 34, 53, 60, ZOLTY, dol=True)
    m.sciety(-86, -24, -50, 50, Z0, Z0+44, 5, 6, GRAFIT)
    m.sciety(-76, -40, -24, 24, Z0+44, Z0+58, 4, 4, ZOLTY)
    m.belka((-30, 0, 44), (0, 0, 40), 13, 9, ZOLTY, konce=False)
    for s in (-1, 1):
        m.sciety(-22, 40, s*50-9, s*50+9, Z0, Z0+15, 1.5, 1.5, GRAFIT)
        m.pret((-74, s*56, Z0), (-74, s*56, 112 if s > 0 else 98), 5, GRAFIT, 4)
    m.pudlo(53, 63, -33, 33, Z0, Z0+12.5, GRAFIT, maty={2: STOP})
    m.pudlo(63, 86, -34, 34, Z0, Z0+7.4, GRAFIT, maty={2: ZAR}, pomin=(3,))


def _d_silosy(m):
    cokol(m)
    for i in range(4):
        for s in (-1, 1):
            m.obrot((-58+34*i, s*30, Z0), (0, 0, 1), [(14, 0), (14, 60), (0, 68)], 5, STAL if (i+(s > 0)) % 3 else GRAFIT)
    m.pudlo(-72, 74, -5.6, 5.6, 84, 93, ZOLTY, dol=True, maty={2: GRAFIT})
    m.sciety(-88, -72, -9, 9, Z0, 104, 1.5, 1.5, GRAFIT)
    m.pudlo(71, 85, -30, 30, Z0, Z0+8, GRAFIT, maty={2: ZOLTY}, pomin=(3,))
    for s in (-1, 1):
        m.obrot((77, s*47, Z0), (0, 0, 1), [(8, 3), (8, 19), (0, 23)], 4, STAL)


def _d_kruszarnia(m):
    cokol(m)
    X = -52.
    V = [(X+sx*b, sy*(b+c), z) for z, b, c in ((30, 13, 0), (52, 27, 3)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    m.bryla(V, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [3, 2, 1, 0], [4, 5, 6, 7]], GRAFIT, pomin=(4,), maty={5: BETON})
    m.pudlo(X-20, X+20, -18, 18, Z0, 34, GRAFIT, pomin=(0, 2))
    m.belka((X+14, 0, 11), (34, 0, 60), 9, 5, ZOLTY, konce=False)
    m.sciety(24, 56, -17, 17, Z0, Z0+46, 2.5, 2.5, GRAFIT)
    m.sciety(29, 52, -12, 12, Z0+46, Z0+58, 3, 3, ZOLTY)
    for s in (1, -1):
        m.belka((50, s*16, 40), (62, s*47, 27), 6.4, 3, ZOLTY, konce=False)
        m.obrot((66, s*50, Z0), (0, 0, 1), [(15, 0), (0, 14)], 7, BETON if s > 0 else STAL)
        m.sciety(-14, 18, s*42-14, s*42+14, Z0, Z0+10, 2, 2, GRAFIT)
        m.pret((4, s*56, Z0), (4, s*56, 34), 6, STAL, 5)


def _d_sklad(m):
    cokol(m)
    Yb, X, ZG = 56., 22., 58.
    for y, k, h in ((-36, WLEWEK, 11), (-12, WLEWEK, 12), (12, WLEWEK, 11), (36, BETON, 13)):
        m.pudlo(-83, -9 if y != 12 else 10, y-8.4, y+8.4, Z0, Z0+h, k, pomin=(0,))
        m.pudlo(40 if abs(y) == 12 else 6, 74, y-8.4, y+8.4, Z0, Z0+h-3, k if y != -36 else BETON, pomin=(0,))
    for s in (1, -1):
        m.belka((X, s*Yb, Z0), (X, s*Yb, ZG-5), 5, 22, ZOLTY, konce=False)
    m.pudlo(X-9, X+9, -Yb-5, Yb+5, ZG-7, ZG, ZOLTY, dol=True)
    m.pudlo(X-9, X+9, -20, -4, ZG, ZG+7, GRAFIT)
    cz = m.czesc('chwytak', 'chwytak', [((X, -12, 33.), (0, 0, 1))])
    with m.ogniwo(cz, 1):
        m.pudlo(X-11, X+11, -20, -4, 22.6, 31.6, WLEWEK, dol=True)
    m.sciety(62, 86, 34, 60, Z0, Z0+20, 1.5, 1.5, GRAFIT)


def _d_chlodnie(m):
    cokol(m)
    for s in (-1, 1):
        for i in range(4):
            x, y = -58+31*i, s*27
            m.pudlo(x-13.6, x+13.6, y-12.4, y+12.4, Z0, Z0+24, GRAFIT, maty={'a': STAL, 'b': STAL})
            m.wielokat([(x+9.6*math.cos(2*PI*(j+.5)/6), y+9.6*math.sin(2*PI*(j+.5)/6), Z0+26) for j in range(6)], CIEMNY)
        with m.uklad(lustro=s < 0):
            m.wielokat([(64, 63, Z0+1), (-76, 63, Z0+1), (-76, 56, Z0+20), (64, 56, Z0+20)], STAL)
    m.pudlo(-78, 68, -9, 9, Z0, Z0+19.6, STAL, pomin=(0,))
    for y, h, r in ((-34, 92, 5.4), (0, 108, 6.2), (34, 92, 5.4)):
        m.pret((78, y, Z0), (78, y, h), r*.95, GRAFIT, 5)


BLISKO = {'z_piec': z_piec, 'z_silosy': z_silosy, 'z_kruszarnia': z_kruszarnia, 'z_sklad': z_sklad, 'z_chlodnie': z_chlodnie}
DALEKO = {'z_piec': _d_piec, 'z_silosy': _d_silosy, 'z_kruszarnia': _d_kruszarnia, 'z_sklad': _d_sklad, 'z_chlodnie': _d_chlodnie}
