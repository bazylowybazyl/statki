"""Pierzeje dzielnic Terra Novy. Oś X biegnie wzdłuż ulicy, wejścia od +Y.
Z = 0 na gruncie, stropy dopasowane do siatki okien biuraTN. Budynki
mieszczą się w 96 × 62 m wraz z wysuniętymi okapami i roślinnością.
"""

pt21_gres = mat('TN • gres palony', (.138, .071, .044), .22, .45)
pt21_miedz = mat('TN • miedź satynowana', (.45, .202, .067), .59, .34)


def pt21_podcien(x, y, w):
    # Cofnięty przeszklony wiatrołap, świetlny fryz w dolnej krawędzi okapu.
    h = 2*PIETRO_TN
    block(x, y, 0, w+1, 5, h, glazing, 1)
    for s in (-1, 1):
        block(x+s*(w/2-.65), y+2.55, 0, .92, .87, h, pt21_miedz)
        block(x+s*(w/2-.65), y+2.99, .75, .44, .41, h-1.6, soft)
    roundbox(x, y+.6, h-.5, w+4, 6.6, 1.15, brass, 2.2, 1)
    block(x, y+3.39, h-.85, w-.5, .61, .52, strip)


def pt21_oranzeria(x, y, z, w, d, h):
    # Szklana kolebka o osi X. Rytm trzech miedzianych ram i świetlik u dołu.
    p = [(1, 0)]+[(cos(i*pi/6), .4+.6*sin(i*pi/6)) for i in range(7)]+[(-1, 0)]
    n = len(p)
    f = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    f += [(i, (i+1) % n, (i+1) % n+n, i+n) for i in range(n)]
    for dx, b, t, m in ((0, w, 1, szklo_ogrodu), (-.5*w, .48, 1.055, brass),
                         (0, .48, 1.055, pt21_miedz), (.5*w, .48, 1.055, brass)):
        v = [(x+dx+s*b*.5, y+t*u*d*.5, z+t*q*h) for s in (-1, 1) for u, q in p]
        emit(v, f, m)
    block(x, y+d*.5, z+.6, w, .71, .59, strip)


def pt21_drzewa(x, y, z, n, krok):
    # Zwarte drzewa karłowate, bez osobnej partii materiału w grze.
    p = [(cos(i*2*pi/5), sin(i*2*pi/5)) for i in range(5)]
    for i in range(n):
        X = x+(i-(n-1)*.5)*krok
        h = 4.1+(i*37 % 11)*.23
        hull(p, [(z-.3, .54, .54, X, y), (z+h*.49, 2.4, 2.2, X, y),
                 (z+h, .86, 1.1, X, y)], foliage if i % 2 else lawn)


def pt21_kamienica(lod):
    # Długa narożna pierzeja handlowa z wyższym skrzydłem i ogrodem zimowym.
    p = PIETRO_TN
    h, g = 14*p, 21*p
    roundbox(0, -2, 0, 89, 47, h, glazing, 9 if lod else 13, 1 if lod else 3)
    roundbox(-16, -3, h-.5, 56, 38, g-h+.5, glazing, 9 if lod else 14, 1 if lod else 3)
    if lod:
        block(0, -2, h-1, 84, 40, 2, pt21_miedz)
        block(-16, -3, g-.5, 44, 27, 8.974, szklo_ogrodu)
        return
    for j in (3, 7, 10, 14):
        roundbox(0, -2, j*p-1, 92, 50, 1.18, pt21_miedz if j % 2 else brass, 14.5, 2)
        block(0, 22.1, j*p-1.48, 63, 1.15, .55, soft)
    for s in (-1, 1):
        x = s*30
        block(x, 21.3, 0, 3.2, 3.45, h, pt21_gres)
        block(x, 23.1, 1, .84, .64, h-2.65, strip)
        pt21_podcien(s*16, 21.5, 20)
        block(44*s, -2, 0, 3.72, 12, h, pt21_gres, 1.2)
        block(45.75*s, -2, .4, .94, 3.8, h-1, brass)
    roundbox(0, -2, h+.11, 89, 47, .93, foliage, 13, 2)
    pt21_drzewa(28, 12, h+1, 4, 5)
    pt21_oranzeria(27.5, -4, h+.92, 20, 16, 9)
    for j in (17, 21):
        roundbox(-16, -3, j*p-1, 59, 41, 1.65, champagne, 15, 2)
    roundbox(-16, -3, g+.6, 56, 38, .77, pt21_gres, 14, 2)
    pt21_oranzeria(-17, -4, g+1.3, 39, 19, 6.8)


def pt21_brama(y, z, m):
    # Profil otwartego przejścia pod budynkiem. Rzeczywisty prześwit w osi Y.
    p = [(-12, 0), (-12, z+1), (12, z+1), (12, 0)]
    p += [(10*cos(i*pi/8), z-10+8*sin(i*pi/8)) for i in range(9)]
    p.reverse()
    n = len(p)
    v = [(x, y+t, h) for t in (-1, 1) for x, h in p]
    f = [tuple(range(n)), tuple(reversed(range(n, 2*n)))]
    f += [(i, i+n, (i+1) % n+n, (i+1) % n) for i in range(n)]
    emit(v, f, m)


def pt21_arkady(lod):
    p = PIETRO_TN
    for s, j in ((-1, 33), (1, 26)):
        x = 28*s
        h = j*p
        roundbox(x, 0, 0, 35 if lod else 34, 50 if lod else 49, h,
                 glazing, 7 if lod else 10, 1 if lod else 3)
        if lod:
            continue
        for k in range(4, j, 8):
            roundbox(x, 0, k*p-.5, 36, 51, 1.17, pt21_miedz, 11, 2)
        # Na całej wysokości przy krawędzi łuku biegnie złocony pion windy.
        block(x-s*16, 1, 0, 3.4, 24, h+1, pt21_gres)
        block(x-s*6, 24.7, 0, 3.6, 3.9, h+1, champagne)
        block(x-s*6, 26.55, 7, .85, .87, h-7.5, soft)
        pt21_podcien(x+s, 24, 11)
        roundbox(x, 0, h-1.5, 37, 52, 2.35, brass, 11.5, 2)
        roundbox(x, 0, h+.7, 34, 49, .85, foliage, 7, 1)
        block(x, -6, h+1.4, 18, 19, 3, pt21_gres)
        block(x, -6, h+4.3, 13, 15, .8, vent)
        pt21_drzewa(x, 13, h+1.35, 3, 6)
    block(0, -1, 7*p, 34, 36, 16*p, glazing)
    if lod:
        block(-28, -1, 33*p-.2, 20, 32, 7.49, foliage)
        return
    for s in (-1, 1):
        pt21_brama(-1+18*s, 7*p, pt21_miedz)
        for j in (7, 15, 23):
            block(0, -1+18*s, j*p-.5, 29, 3, .99, brass)
            block(0, -1+19.5*s, j*p-.36, 26, .63, .51, strip)
    block(0, -1, 23*p-.25, 30, 34, 1.5, foliage)
    pt21_drzewa(0, 8, 23*p+1.21, 4, 5)



def pt21_kaskada(lod):
    # Cztery cofnięcia na skos. Przy ulicy pozostają szerokie ogrody.
    p = PIETRO_TN
    for j in range(4):
        x, y = (0, 5, 12, 19)[j], -3*j
        w, d = (87, 72, 55, 37)[j], 49-8*j
        z, h = j*7*p, (j+1)*7*p
        if lod:
            a, b = w/2+1, d/2+1.5
            r = b*.42
            obrys = [(-a+r*.45, -b+r*.05), (a-r*.45, -b+r*.05),
                     (a, b-r), (a-r, b), (-a+r, b), (-a, b-r)]
            if j == 3:
                del obrys[2]
            hull(obrys, [(max(0, z-.4), 1, 1, x, y), (h, 1, 1, x, y)], glazing)
            continue
        roundbox(x, y, max(0, z-.5), w, d, 7*p+(.5 if j else 0), glazing, d*.31, 3)
        roundbox(x, y, h-1.6, w+5, d+5, 1.77, pt21_miedz, d*.31+2.5, 2)
        roundbox(x, y, h+.12, w+2, d+2, .91, foliage, d*.31+1, 2)
        for s in (-1, 1):
            block(x, y+s*(d/2+.63), h-2.22, w-d*.54, 1.54, .74, soft)
            block(x+s*(w-d*.62)*.44, y+d/2, z, 2.7, 2.45, 7*p-1, patina)
        if j != 3:
            pt21_drzewa(x, y+d/2-2, h+.96, 4 if j < 2 else 3, 10)
    if lod:
        block(19, -9, 28*p-.5, 26, 16, 9.488, pt21_miedz)
        return
    pt21_podcien(0, 24.5, 22)
    pt21_oranzeria(19, -9, 28*p+.97, 26, 15, 7.6)


def pt21_polksiezyc(lod):
    # Łukowe segmenty pierzei kończą się półkolistymi wykuszami. Każdy
    # prowadzony przekrój ma wklęsły i wypukły bok oraz własny dach.
    p = PIETRO_TN
    a = 43*pi/180
    r = 47
    def obrys(t, n, k):
        profil = []
        for j in range(n+1):
            v = a*(2*j/n-1)
            profil.append(((r+t)*sin(v), 42-(r+t)*cos(v)))
        x = r*sin(a)
        y = 42-r*cos(a)
        for j in range(1, k):
            v = a+j*pi/k
            profil.append((x+t*sin(v), y-t*cos(v)))
        for j in range(n+1):
            v = a*(1-2*j/n)
            profil.append(((r-t)*sin(v), 42-(r-t)*cos(v)))
        for j in range(1, k):
            v = -a+pi+j*pi/k
            profil.append((-x+t*sin(v), y-t*cos(v)))
        return profil

    def luk(z, h, t, m, n=6, k=5):
        hull(obrys(t, n, k), [(z, 1, 1, 0, 0), (z+h, 1, 1, 0, 0)], m)

    wysokosc = p*31
    if lod:
        luk(0, wysokosc, 14.5, glazing, 4, 3)
        luk(wysokosc-.4, 7.6, 9.6, pt21_miedz, 3, 2)
        return
    luk(0, wysokosc, 13.25, glazing, 10, 7)
    for j in (3, 9, 15, 21, 27, 31):
        luk(j*p-1.04, 1.24, 14.9, brass if j % 3 else pt21_miedz)
    for j in (3, 21, 31):
        luk(j*p-1.73, .8, 14.05, soft, 5, 4)
    luk(wysokosc+.1, .84, 13.8, foliage)
    pt21_oranzeria(0, -5, wysokosc+.91, 24, 12, 5.96)
    for s in (-1, 1):
        x, y = s*r*sin(a), 42-r*cos(a)
        pt21_podcien(x, y+13.2, 9.5)
        pt21_drzewa(x, y+2.4, wysokosc+.9, 2, 6)
        block(x+s*12.7, y, 0, 3, 6, wysokosc, pt21_gres)
        block(x+s*14.15, y, 1, .45, 1.17, wysokosc-3, strip)



def pt21_mirador(lod):
    # Wąska wieża połączona z niską galerią. Górna część ramy zwija
    # się nad dach, zostawiając po drugiej stronie balkon widokowy.
    p = PIETRO_TN
    profil = [(0, 0, 0, 32, 25), (11*p, 0, 0, 32, 25),
              (15*p, 6, 0, 22, 18), (44*p, 6, 0, 22, 18),
              (55*p, -2, 0, 14, 15)]
    if lod:
        obrys = [(-.57, -1), (.57, -1), (1, -.57), (1, .57),
                 (.57, 1), (-.57, 1), (-1, .57), (-1, -.57)]
        profil = [(z, x-1 if z > 11*p else x, y, w+1.5, d+1.3) for z, x, y, w, d in profil]
    else:
        obrys = []
        for j, (u, t) in enumerate(((1,1), (-1,1), (-1,-1), (1,-1))):
            for i in range(4):
                a = pi*.5*(j+i/3)
                obrys.append((u*.37+.63*cos(a), t*.37+.63*sin(a)))
    hull(obrys, [(z, w, d, x, y) for z, x, y, w, d in profil], glazing)
    h = 55*p
    if lod:
        block(-2, 0, h-.6, 23, 24, 11.6, brass)
        return
    block(-16, 0, 0, 5, 15, h+2, pt21_gres, 1.7)
    block(-18.5, 0, 10*p, .8, 3.4, h-10*p, brass)
    for s in (-1, 1):
        for dx, w, m in ((0, 3.8, champagne), (1.84, .83, strip)):
            hull([(-1, -1), (1, -1), (1, 1), (-1, 1)],
                 [(z, w*.5, w*.5, x+a*.36, s*(d+dx)) for z, x, y, a, d in profil], m)
    for j in (3, 11, 16, 25, 34, 43):
        w, d, x = (67, 53, 0) if j <= 11 else (47, 39, 6)
        roundbox(x, 0, j*p-.61, w, d, 1.4, brass if j % 3 else pt21_miedz, d*.31, 2)
    roundbox(6, 0, 25*p, 52, 45, 1.8, pt21_gres, 15, 2)
    roundbox(6, 0, 25*p+1.68, 50, 43, .83, foliage, 14, 2)
    roundbox(6, 0, 25*p-1, 50, 43, 1.1, soft, 14, 2)
    for s in (-1, 1):
        block(-8, s*25, 0, 3.2, 3.7, 11*p, pt21_gres)
        block(-8, s*26.9, .7, 1.2, .75, 11*p-1.6, brass)
        block(-2, s*13.2, h+2.25, 8, .83, .67, strip)
    roundbox(-2, 0, h-.7, 33, 35, 2.45, champagne, 12, 3)
    roundbox(-2, 0, h+1.61, 25, 26, 7, glazing, 9.5, 3)
    roundbox(-2, 0, h+8.54, 28, 29, 1.7, brass, 10, 2)
    block(-2, 0, h+10, 17, 15, 1, pt21_gres, 3)
    pt21_podcien(0, 25, 14)


def pt21_opal(lod):
    # Dwa miękkie, przesunięte względem siebie piony. Obsługuje je wspólna
    # klatka wind z miedzianą okładziną i świetlną szczeliną przy gzymsie.
    p = PIETRO_TN
    for x, y, r, j in ((9, 3, 20.5, 45), (-19, -6.5, 16, 29)):
        h = j*p
        drum(x, y, 0, r*1.1 if lod else r, h, glazing, 8 if lod else 20)
        if lod:
            if x > 0:
                drum(x, y, h-.5, r+2, 12, pt21_miedz, 6, 13)
            else:
                block(x, y, h-.7, 21, 21, 6, foliage)
            continue
        for k in range(4, j, 7):
            drum(x, y, k*p-.5, r+1.45, 1.12, pt21_miedz, 12)
        drum(x, y, h-1.6, r+2.2, 1.9, brass, 18)
        drum(x, y, h-2.28, r+1.3, .81, soft, 18)
        drum(x, y, h+.21, r+.4, .87, foliage, 16)
        if x > 0:
            drum(x, y, h+.9, r*.8, 7.4, glazing, 16)
            drum(x, y, h+8, r*.88, 2.05, pt21_miedz, 16, 13)
            drum(x, y, h+9.77, 12, 1.73, vent, 12)
        else:
            pt21_drzewa(x, y, h+.9, 3, 7)
    if lod:
        return
    block(-7, 7, 0, 6, 14, 44*p, pt21_gres, 2)
    block(-7, 14, 2, 2, 1.35, 44*p-4, brass)
    block(-7, 14.66, 4*p, .88, .61, 39*p, strip)
    pt21_podcien(9, 23.2, 13)


def zestaw_pierzei_tn():
    modele = (('Pasaż', pt21_kamienica), ('Arkady', pt21_arkady),
              ('Sady', pt21_kaskada), ('Półksiężyc', pt21_polksiezyc),
              ('Mirador', pt21_mirador), ('Opal', pt21_opal))
    for i, (nazwa, buduj) in enumerate(modele):
        for lod in (False, True):
            station(f'Pierzeja-{i}' + ('-LOD' if lod else ''), nazwa)
            buduj(lod)
            section('TN  /  ' + nazwa + (' z daleka' if lod else ''), f'pierzeja-{i}', 'wieza')
