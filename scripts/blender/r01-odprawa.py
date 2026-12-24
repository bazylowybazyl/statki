"""Terra Nova • odprawa lotów z przestrzeni. Dwa kompletne skrzydła w metrach.
Lokalna oś U biegnie wzdłuż terminala. V rośnie od poszycia w kierunku tunelu.
Za V=504 zaczynają się kieszenie na filary, V=839 wyznacza skraj pasa.
"""


def odp21_zamknij(s, nazwa, kod, rodzaj):
    # Obrót o ćwierć obrotu. W drugiej nawie odwracamy również bieg U,
    # dzięki czemu światła obu skrzydeł i fasady mają zgodne normalne.
    for i, (u, v, z) in enumerate(V):
        V[i] = (s*(2824-v), 6760+s*(u-6760), z)
    skrot = 'p' if s > 0 else 'm'
    section('Odprawa  /  ' + skrot.upper() + '  /  ' + nazwa,
            'odp-' + skrot + '-' + kod, rodzaj)


def odp21_pas(a, b, m, zamknij=False):
    n = len(a)
    k = n if zamknij else n-1
    emit(a+b, [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(k)], m)


def odp21_tafla(p, m):
    emit(p, [tuple(range(len(p)))], m)


def odp21_lico(u, v, z, w, h, m, tyl=False):
    a = w*.5
    p = [(u-a, v, z), (u-a, v, z+h), (u+a, v, z+h), (u+a, v, z)]
    odp21_tafla(p[::-1] if tyl else p, m)


def odp21_poklad(u, v, z, w, d, m):
    a, b = .5*w, .5*d
    odp21_tafla([(u-a, v-b, z), (u+a, v-b, z), (u+a, v+b, z), (u-a, v+b, z)], m)


def odp21_warstwy(u, poziomy, n, dach):
    """Przekroje wzdłuż Z. Położenie uskoku tarasu ustala para tył-przód."""
    def obrys(z, w, t, p):
        a = w/2
        if n == 4:
            q = [(-a, t), (a, t), (a, p), (-a, p)]
        else:
            r = min(a*.49, (p-t)*.36)
            q = []
            for j, (x, y) in enumerate(((a-r, p-r), (-a+r, p-r),
                                         (-a+r, t+r), (a-r, t+r))):
                for i in range(n//4):
                    k = pi*.5*(j+i/(n//4-1))
                    q.append((x+r*cos(k), y+r*sin(k)))
        return [(u+x, y, z) for x, y in q]

    a = obrys(*poziomy[0][:4])
    for z, w, t, p, m in poziomy[1:]:
        b = obrys(z, w, t, p)
        odp21_pas(a, b, m, True)
        a = b
    odp21_tafla(a, dach)


def odp21_kadlub(lod):
    # Kaseta magistral jest wspólna dla czterech zatok. Biegnie również
    # pod łącznikami dźwigarów i ponad ścianami stanowisk kontroli.
    block(6760, 125, -842, 7480, 142, 737, graphite)
    if lod:
        block(6760, 211, -124, 7480, 340, 798, technika)
        block(6760, 201, 667, 7480, 390, 40, champagne)
    else:
        odp21_warstwy(6760, [
            (-165, 7480, 32, 354, None), (-100, 7480, 11, 385, titan),
            (-53, 7480, 11, 385, champagne), (186, 7480, 11, 385, technika),
            (205, 7480, 5, 414, brass), (247, 7480, 5, 414, porcelain),
            (253, 7480, 5, 414, soft), (271, 7480, 25, 394, steel),
            (604, 7480, 25, 394, technika), (633, 7480, 8, 427, champagne),
            (642, 7480, 8, 427, soft), (695, 7480, 8, 427, porcelain),
            (707, 7480, 19, 402, brass)], 8, titan)
        for z, m in ((-751, steel), (-682, patina), (-613, brass), (-545, titan)):
            beam((3025, 35, z), (10495, 35, z), 64, m, n=6)
        for j in range(10):
            u = 3180+740*j
            block(u, 30, -759, 109, 59, 659, steel, 17)
            odp21_lico(u, .3, -659, 33, 387, soft, True)
            for z in (-430, -323, -216):
                odp21_lico(u+354, 53, z, 517, 47, patina, True)
            block(u+324, 218, 694, 452, 311, 35, graphite, 43)
            for k in (-1, 0, 1):
                odp21_poklad(u+324, 217+k*68, 730, 390, 44, vent)
    for u in (3400, 5620, 7900, 10120):
        if lod:
            block(u, 285, -810, 289, 371, 1689, steel)
            continue
        odp21_warstwy(u, [
            (-828, 253, 56, 467, None), (-207, 249, 56, 467, titan),
            (-138, 279, 29, 485, brass), (636, 279, 29, 485, graphite),
            (693, 255, 36, 475, champagne), (852, 255, 36, 475, technika),
            (881, 276, 17, 494, porcelain)], 8, steel)
        block(u, 485, -44, 58, 24, 605, patina)
        odp21_lico(u, 497.6, -21, 21, 545, soft)
    for u in (3161, 10359):
        if lod:
            block(u, 440, -842, 238, 701, 1820, champagne)
        else:
            odp21_warstwy(u, [
                (-842, 236, 51, 770, None), (-606, 236, 51, 770, titan),
                (-535, 236, 51, 787, champagne), (629, 236, 51, 787, technika),
                (686, 249, 35, 800, porcelain), (889, 249, 35, 800, technika),
                (978, 234, 95, 740, champagne)], 8, steel)
            block(u, 785, -496, 68, 32, 1070, patina)
            odp21_lico(u, 802, -439, 20, 943, soft)


def odp21_luk(u):
    # Światło wnęki. Prosty odcinek przyjmuje ruch do Z=-307.
    def linia(v, r):
        a = [(u+220+r, v, -612)]
        for s in (1, -1):
            for i in range(5):
                t = (i+(4 if s < 0 else 0))*pi/8
                a.append((u+s*220+r*cos(t), v, -307+r*sin(t)))
        return a + [(u-220-r, v, -612)]

    profil = [(210, 108, None), (400, 108, steel), (418, 108, soft),
              (667, 108, graphite), (703, 108, brass), (711, 108, strip),
              (751, 108, champagne), (771, 125, porcelain),
              (771, 143, brass), (771, 151, soft), (738, 176, porcelain),
              (642, 176, steel)]
    a = linia(*profil[0][:2])
    for v, r, m in profil[1:]:
        b = linia(v, r)
        odp21_pas(a, b, m)
        a = b
    odp21_lico(u, 199, -606, 676, 432, void)
    odp21_lico(u, 202, -421, 599, 169, wnetrze)
    odp21_lico(u, 204, -445, 604, 14, strip)
    for i in (-2, -1, 0, 1, 2):
        odp21_lico(u+i*112, 204, -412, 10, 161, patina)
    for s in (-1, 1):
        block(u+s*362, 765, -612, 67, 45, 205, graphite, 10)
        odp21_lico(u+s*362, 788.5, -596, 22, 167, aqua)
        odp21_poklad(u+s*255, 523, -611.4, 17, 591, signal)
        for j in range(5):
            odp21_poklad(u+s*173, 336+j*108, -611.3, 10, 68, soft)
        for j in range(3):
            v = 590+74*j
            q = [(u, v-28, -611.1), (u+s*104, v+4, -611.1),
                 (u+s*104, v+21, -611.1), (u, v-11, -611.1)]
            odp21_tafla(q if s > 0 else q[::-1], strip if j == 2 else bone)


def odp21_numer(u, s, lod):
    # Numeracja obiega halę w jednym kierunku. Tablice leżą na piętrze
    # kontroli nad bramą, światła i posadzka należą do stanowiska.
    nr = (4280, 6310, 7210, 9240).index(u) + (1 if s > 0 else 5)
    if lod:
        odp21_lico(u, 789, -48, 194, 96, graphite)
        odp21_lico(u, 790, -25, 82, 50, soft)
        return
    block(u, 754, -61, 205, 43, 122, graphite, 16)
    kreski = ((0, 41, 38, 8), (20, 21, 8, 36), (20, -21, 8, 36),
              (0, -41, 38, 8), (-20, -21, 8, 36), (-20, 21, 8, 36),
              (0, 0, 38, 8))
    cyfry = ('012345', '12', '01643', '01623', '5612',
             '05623', '056234', '012', '0123456')
    for k, cyfra in ((-1, 0), (1, nr)):
        for segment in cyfry[cyfra]:
            x, z, w, h = kreski[int(segment)]
            odp21_lico(u+k*31+x, 777, z-h/2, w, h, enamel)
        for z in (-24, 0, 24):
            odp21_lico(u+k*76, 777, z-6, 12, 12, brass if z else soft)


def odp21_nabrzeze(c, wloty, lod):
    block(c, 505, -662, 1920, 658, 50, steel, 0 if lod else 38)
    block(c, 431, -842, 1890, 529, 184, graphite)
    block(c, 475, -174, 1936, 682, 63, champagne, 0 if lod else 44)
    krawedzie = [c-948] + [e for x in wloty for e in (x-332, x+332)] + [c+948]
    for a, b in zip(krawedzie[::2], krawedzie[1::2]):
        u, w = (a+b)/2, b-a
        block(u, 445, -612, w, 516, 464, titan)
        if lod:
            continue
        odp21_lico(u, 704, -512, w-78, 198, technika)
        odp21_lico(u, 704.7, -535, w-64, 18, brass)
        for s in (-1, 1):
            block(u+s*(w/2-51), 696, -612, 43, 61, 442, patina)
        if w > 480:
            for k in (-1, 0, 1):
                x = u+k*w*.23
                block(x, 699, -612, 52, 65, 454, champagne)
                odp21_lico(x, 733, -560, 15, 259, soft)
            block(u, 727, -285, w-96, 123, 32, porcelain)
            odp21_lico(u, 790, -273, w-133, 9, strip)
    if lod:
        for x in wloty:
            odp21_lico(x, 208, -475, 618, 195, soft)
            odp21_lico(x, 818, -172, 712, 19, strip)
        return
    for x in wloty:
        odp21_luk(x)
    for z, m in ((-780, patina), (-705, brass)):
        beam((c-929, 738, z), (c+929, 738, z), 65, m, n=8)
    for j in range(6):
        x = c-891+j*356.4
        block(x, 708, -830, 64, 189, 173, titan, 24)
        odp21_lico(x, 803, -796, 28, 113, champagne)
    odp21_lico(c, 835, -647, 1771, 8, soft)
    odp21_lico(c, 817, -154, 1769, 17, brass)


def odp21_zielen(u, v, z, n, krok):
    # Kilkudziesięciometrowej wysokości korony nad wspólnym żywopłotem.
    # Rośliny należą do sekcji tarasu i nie obciążają systemu nasadzeń miasta.
    block(u, v, z, n*krok, 46, 13, foliage, 16)
    for i in range(n):
        x = u+(i-(n-1)/2)*krok
        y = v+((i*7)%13)-6
        h = 26+((i*11)%23)
        r = min(krok*.5, 15+((i*17)%10))
        if i%7 != 5:
            tek_krzew(x+4*sin(i*3.7), y, z+8, r, h, foliage if i%3 else lawn, i)


def odp21_oranzeria(u, v, z):
    def luk(x, r):
        return [(x, v+r*cos(t*pi/6), z+r*sin(t*pi/6)) for t in range(7)]

    a, b = luk(u-386, 49), luk(u+386, 49)
    odp21_pas(a, b, szklo_ogrodu)
    odp21_tafla(a[::-1], szklo_ogrodu)
    odp21_tafla(b, szklo_ogrodu)
    for j in range(-4, 5):
        odp21_pas(luk(u+j*95-5, 52), luk(u+j*95+5, 52), brass)
    block(u, v, z+48, 774, 19, 8, porcelain)
    block(u, v+47, z, 778, 9, 6, soft)


def odp21_radar(u, h, s):
    # Antena na niskiej części dachu, z czaszą, obrzeżem i promiennikiem.
    v = 274
    n = Vector((.59*s, .67, .78)).normalized()
    a = n.cross(Vector((0, 0, 1))).normalized()
    b = n.cross(a)
    p = Vector((u, v, h+115))
    def obrecz(r, z):
        return [p+n*z + r*(cos(j*pi/5)*a + sin(j*pi/5)*b) for j in range(10)]
    drum(u, v, h-2, 55, 81, titan, 6, 29)
    beam((u, v, h+71), p, 36, brass)
    zew, rant, wew = obrecz(106, 28), obrecz(100, 39), obrecz(36, 3)
    odp21_pas(zew, rant, champagne, True)
    odp21_pas(rant, wew, steel, True)
    odp21_tafla(wew, patina)
    emit([p-n*11]+zew, [(0, 1+(j+1)%10, 1+j) for j in range(10)], graphite)
    beam(p, p+n*110, 9, brass)
    beam(p+n*101, p+n*124, 22, soft)


def odp21_galeria(c, przesuniecie, h, lod):
    # Dolna galeria opasuje stanowiska. Dwa wyższe poziomy ustępują
    # miejsca ogrodom, szklarniom i promenadzie z widokiem na podejście.
    a = h*.20
    b = h*.62
    if lod:
        odp21_warstwy(c, [
            (-128, 1912, 34, 785, None), (a-46, 1912, 34, 785, technika), (a, 1912, 34, 785, sterownia),
            (a, 1778, 41, 643, foliage), (b, 1778, 41, 643, technika),
            (b, 1588, 58, 526, foliage), (h, 1588, 58, 526, technika)],
            8, champagne)
        return
    odp21_warstwy(c, [
        (-135, 1928, 21, 786, None), (-86, 1928, 21, 786, porcelain),
        (-74, 1900, 29, 753, soft), (a-119, 1900, 29, 753, technika), (a-73, 1900, 29, 753, sterownia),
        (a-52, 1920, 18, 814, champagne), (a-43, 1920, 18, 814, strip),
        (a, 1920, 18, 814, porcelain), (a, 1756, 44, 649, lawn),
        (b-62, 1756, 44, 649, technika), (b-39, 1778, 25, 693, brass),
        (b-30, 1778, 25, 693, soft), (b, 1778, 25, 693, porcelain),
        (b, 1578, 65, 532, foliage), (h-114, 1578, 65, 532, technika),
        (h-91, 1612, 41, 580, champagne), (h-80, 1612, 41, 580, soft),
        (h-32, 1612, 41, 580, porcelain), (h, 1575, 63, 559, brass)],
        12, titan)
    for k in (-2, -1, 0, 1, 2):
        x = c+k*285
        block(x, 753, -74, 23, 24, a+14, champagne)
        block(x, 649, a, 17, 26, b-a-53, patina)
        odp21_lico(x, 663, a+12, 6, b-a-88, soft)
    s = 1 if przesuniecie >= 0 else -1
    # Ściana nad galerią: po jednej stronie hali czerpnie w złotych ramach, po drugiej rozdzielnie i bramy magazynów.
    w = b-a-150
    for k in (-1.5,-.5,.5,1.5):
        x = c+k*285
        if (k > 0) == (s > 0):
            tek_zaluzja(x, 650, a+44, 176, w, 1, 7)
        elif abs(k) < 1:
            tek_brama(x, 650, a+4, 130, w*.86, 1, False, False, 20, 1)
        else:
            tek_szafa(x, 650, a+40, 170, w, 1, 4)
    odp21_oranzeria(c-s*239, 731, a)
    odp21_zielen(c+s*381, 752, a, 10, 43)
    odp21_zielen(c, 627, b, 19, 62)
    odp21_lico(c, 815, a-37, 1320, 6, brass)
    odp21_lico(c, 581, h-66, 904, 15, patina)
    odp21_radar(c-s*542, h, -s)


def odp21_slonce(u, v, z, k):
    # Płaskorzeźba na czole wieży kontroli. Środek, promienie i skrzydła.
    odp21_tafla([(u+k*21*cos(i*pi/8), v, z-k*21*sin(i*pi/8))
                 for i in range(16)], enamel)
    for j in (2, 3, 4, 5, 6, 10, 11, 12, 13, 14):
        t = j*pi/8
        def punkt(r, a):
            return (u+k*r*cos(a), v, z+k*r*sin(a))
        odp21_tafla([punkt(26, t-.071), punkt(26, t+.071),
                     punkt(45 if j in (4, 12) else 38, t)], enamel)
    for s in (-1, 1):
        for i in range(3):
            w, h = 84-i*13, 10-11*i
            p = [(u+s*k*x, v, z+k*y) for x, y in
                 [(25, h), (w-15, h), (w, h+10), (25, h+7)]]
            odp21_tafla(p[::-1] if s > 0 else p, brass)


def odp21_kontrola(u, h, z, glowna, lod):
    # Z oznacza poziom zwieńczenia pod antenami. Centrum nadzoruje
    # podejście z obu stron, mniejsze latarnie wskazują zmianę strefy.
    w = 860 if glowna else 649
    a = z-334
    koniec = z+(231 if glowna else 157)
    if lod:
        odp21_warstwy(u, [
            (h-25, w*.76, 80, 557, None), (a, w*.59, 117, 525, technika),
            (a+83, w, 51, 708, porcelain), (z-82, w, 51, 708, sterownia),
            (z-31, w, 51, 708, champagne), (z, w*.8, 101, 651, titan)],
            8, steel)
        block(u, 363, z, 54, 53, koniec-z, champagne)
        return
    odp21_warstwy(u, [
        (h-26, w*.82, 77, 544, None), (h+42, w*.82, 77, 544, porcelain),
        (h+55, w*.74, 88, 518, brass), (a, w*.58, 123, 481, technika),
        (a+14, w*.59, 119, 484, soft), (a+81, w*.91, 52, 680, champagne),
        (a+101, w*.91, 52, 680, patina), (a+112, w*.91, 52, 680, strip),
        (a+135, w*.87, 67, 672, porcelain), (z-103, w*.97, 44, 724, sterownia),
        (z-87, w, 32, 747, brass), (z-78, w, 32, 747, soft),
        (z-42, w, 32, 747, porcelain), (z, w*.74, 95, 616, champagne)],
        12, steel)

    for s in (-1, 1):
        # Złote piony po obu stronach przeszklonej szyi latarni.
        x = s*w
        beam((u+x*.288, 393, h+7), (u+x*.225, 399, a+23), 52, porcelain, 133)
        beam((u+x*.29, 458, h+17), (u+x*.228, 464, a+17), 13, soft, 17)
        for j in (1, 2):
            beam((u+x*.108*j, 668, a+135), (u+x*.117*j, 721, z-101),
                 14, champagne, 19)
    block(u, 493, h+29, 113, 81, a-h+3, champagne, 24)
    odp21_lico(u, 535, h+71, 72, a-h-90, patina)
    odp21_lico(u, 536, h+113, 21, a-h-154, strip)
    if glowna:
        block(u, 528, a-327, 362, 58, 242, graphite, 27)
        odp21_slonce(u, 559, a-209, 1.94)

    drum(u, 363, z-2, 109, 39, graphite, 10, 93)
    drum(u, 363, z+37, 79, 18, brass, 10)
    for k in (-1, 0, 1):
        x = u+k*(183 if glowna else 132)
        szczyt = koniec-(58+29*k if k else 0)
        block(x, 363, z, 34, 31, szczyt-z-9, titan)
        block(x, 363, szczyt-11, 39, 38, 11, alert)
        if k:
            block(x, 363, szczyt-55, 81, 41, 19, champagne)
    if glowna:
        for k in (-1, 1):
            block(u, 363, z+124+28*k, 263, 29, 16, brass)
            odp21_lico(u, 379, z+127+28*k, 228, 8, soft)


def zestaw_odprawy_tn():
    # Te same adresy i ta sama kolejność części w obu wariantach montażu.
    sektory = (
        (4510, (4280,), 316, 741, 1354, 'wejscie'),
        (6760, (6310, 7210), 85, 858, 1952, 'centrala'),
        (9010, (9240,), -344, 794, 1482, 'wyjscie'))
    for lod in (False, True):
        station('Odprawa' + ('-LOD' if lod else ''), 'Skrzydła kontroli lotów')
        for s in (1, -1):
            odp21_kadlub(lod)
            odp21_zamknij(s, 'Magistrale i galerie zaplecza', 'grzbiet', 'nosne')
            for c, bramy, du, h, z, kod in sektory:
                odp21_nabrzeze(c, bramy, lod)
                odp21_zamknij(s, 'Nabrzeże  /  '+kod, kod+'-doki', 'nosne')
                odp21_galeria(c, du, h, lod)
                for u in bramy:
                    odp21_numer(u, s, lod)
                odp21_zamknij(s, 'Ogrody i sala  /  '+kod, kod+'-ogrody', 'galeria')
                odp21_kontrola(c+du, h, z, len(bramy) > 1, lod)
                odp21_zamknij(s, 'Kontrola lotów  /  '+kod, kod+'-latarnia', 'wieza')
