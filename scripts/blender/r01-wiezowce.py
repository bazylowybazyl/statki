"""Wieżowce Terra Novy dla orbity 21. Przód w +Y, stopa na z = 0.
Każdy budynek ma jeden punkt montażu przy obu gęstościach. Rozstaw okien
bierze materiał biur z PIETRO_TN i PRZESLO_TN. Wymiary wejściowe w metrach.
"""


def wtz_korpus(przekroje, m, n):
    """Przekroje (z, x, y, szerokość, głębokość, promień naroża)."""
    v = []
    for z, x, y, w, d, r in przekroje:
        r = min(r, min(w, d)*.485)
        if n == 1:
            # Jedna cięciwa narożnika ma zbliżoną powierzchnię do pełnego łuku.
            r *= .655
        for j, (u, t) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for i in range(n+1):
                a = pi*.5*(j+i/n)
                v.append((x+u*(w/2-r)+r*cos(a), y+t*(d/2-r)+r*sin(a), z))
    p = 4*(n+1)
    f = [tuple(reversed(range(p))), tuple(range(len(v)-p, len(v)))]
    for i in range(0, len(v)-p, p):
        for j in range(p):
            a, b = i+j, i+(j+1) % p
            f.append((a, b, b+p, a+p))
    emit(v, f, m)


def wtz_zebro(os, w, d, m):
    # Ciągłe pionowe pióro. Zmiana kierunku biegnie w ślad za narożem.
    hull([(-w/2, -d/2), (w/2, -d/2), (w/2, d/2), (-w/2, d/2)],
         [(z, 1, 1, x, y) for x, y, z in os], m)


def wtz_maszt(x, y, z, h):
    drum(x, y, z, 2.6, 4, brass, 8)
    drum(x, y, z+3.75, 1.25, h-4.5, steel, 6, .59)
    drum(x, y, z+h-1, .95, 1, alert, 6)


def wtz_dach(x, y, z, w, d):
    block(x, y, z, w, d, 4.1, champagne, 5, 1.25)
    for i in (-1, 0, 1):
        block(x+w*.28*i, y, z+4.05, w*.19, d*.72, 1.27, vent)
        block(x+w*.28*i, y+d*.36, z+4.05, w*.19, .45, 1.4, brass)


def wtz_wejscie(x, y, w):
    # Wejście przy płaskim odcinku fasady. Słupy obejmują szklany przedsionek.
    block(x, y+1.5, 0, w+2, 9.5, 1.2, champagne, 2)
    block(x, y+1, 1, w-4, 6.5, 11.6, glazing, 2)
    for i in (-1, 1):
        block(x+i*(w*.5-1.6), y+4.6, 1, 1.5, 2.4, 11.4, brass)
    roundbox(x, y+1.8, 12.25, w+5, 11.2, 1.9, porcelain, 4, 2)
    block(x, y+7.3, 12.48, w-3, .42, .61, strip)


def wtz_skrzydlo(lod):
    # Jedno ramię wyrasta z promenady i zawija się na dach. Drugie jest
    # pionową kasetą wind. Kondygnacje szczytu cofają się po ćwiartce elipsy.
    p = PIETRO_TN
    profil = [(0, -6, 0, 120, 98, 36)]
    for j in range(7):
        a = j*pi/12
        if not lod or j % 2 == 0:
            profil.append((p*(90+64*sin(a)), -6+34*(1-cos(a)), 0,
                           120-68*(1-cos(a)), 98-16*(1-cos(a)), 36-16*(1-cos(a))))
    h = p*154
    if lod:
        profil = [(z, x-2, y, w+4, d+2, r) for z, x, y, w, d, r in profil]
    wtz_korpus(profil, glazing, 1 if lod else 4)
    block(54, 0, 0, 21, 43, h+4, porcelain, 0 if lod else 7)
    roundbox(28, 0, h-.75, 60, 90, 5, porcelain, 24, 1 if lod else 3)
    if lod:
        hull([(-1,-1), (1,-1), (1,1), (-1,1)],
             [(z, 4.25, d/2+3.15, x-w/2+r, 0) for z, x, y, w, d, r in profil], porcelain)
        roundbox(-6, 0, 82*p-1, 142, 117, 6.4, champagne, 30, 1)
        block(28, -5, h+4, 33, 35, 7, champagne)
        block(28, -15, h+10, 2, 2, 20, steel)
        return
    for s in (-1, 1):
        os = [(x-w/2+r, s*d/2, z) for z, x, y, w, d, r in profil]
        wtz_zebro(os, 8.5, 8.3, porcelain)
        wtz_zebro([(x, y+s*4.1, z) for x, y, z in os], 2.2, 1.1, strip)
        wtz_zebro([(x+w/2-r, s*d/2, z) for z, x, y, w, d, r in profil],
                  3.5, 5.3, champagne)
    block(64, 0, 5, 3.2, 22, h-9, graphite)
    for s in (-1, 1):
        block(65.5, s*9, 15, 2, 1.55, h-32, soft)
    # Na zewnątrz łuku biegnie szeroki grzbiet widoczny od strony doków.
    os = [(x-w/2, 0, z) for z, x, y, w, d, r in profil]
    wtz_zebro(os, 8, 18, bone)
    wtz_zebro([(x-4, y, z) for x, y, z in os], 2, 5, strip)
    for j in range(6, 90, 12):
        roundbox(-6, 0, j*p-.8, 123, 101, 2.25, champagne, 37, 3)
    for z, x, y, w, d, r in profil[1:-1]:
        roundbox(x, y, z-.7, w+3, d+3, 1.6, brass, r+1.5, 2)
    # Wiszący ogród u podstawy łuku.
    roundbox(-6, 0, 82*p-1, 142, 117, 5.3, porcelain, 45, 3)
    roundbox(-6, 0, 82*p+4.15, 138, 113, 1.1, foliage, 43, 3)
    for s in (-1, 1):
        block(-6, 57*s, 82*p+4, 46, 1.5, 2.8, brass)
        block(-6, 57.7*s, 82*p+5.9, 41, .5, .82, soft)
    # Maska przechodzi przez front kasety dźwigów i krawędź szklanego trzonu.
    block(54, 29, h-33, 18.5, 25, 16, graphite, 1.8)
    znak(54, 41.57, h-25, 11, enamel)
    roundbox(28, 0, h+4.1, 55, 85, 1.45, brass, 21, 3)
    wtz_dach(28, -5, h+5.4, 33, 35)
    wtz_maszt(28, -15, h+10.5, 19.5)
    wtz_wejscie(-6, 49, 35)


def wtz_latarnia(lod):
    # Trzy obłe galerie z cofniętym piętrem transferowym i latarnią widokową.
    p = PIETRO_TN
    n = 8 if lod else 20
    promien = 1.033 if lod else 1
    okrag = [(promien*cos(2*pi*i/n), promien*sin(2*pi*i/n)) for i in range(n)]
    warstwy = [(0, 70, 57, 0, 0), (16*p, 70, 57, 0, 0),
               (20*p, 57, 46, 0, 0), (38*p, 57, 46, 0, 0),
               (43*p, 72, 58, 0, 0), (56*p, 72, 58, 0, 0)]
    hull(okrag, warstwy, glazing)
    gzyms = [(cos(2*pi*i/10), sin(2*pi*i/10)) for i in range(10)] if lod else okrag
    hull(gzyms, [(56*p-.5, 82 if lod else 76, 67 if lod else 62, 0, 0),
                 (57*p, 82 if lod else 76, 67 if lod else 62, 0, 0),
                 (58*p, 66, 54, 0, 0)], porcelain)
    hull(okrag, [(58*p-.5, 44, 34, -8, 0), (65*p, 44, 34, -8, 0)], glazing)
    if lod:
        hull(okrag, [(65*p-.7, 47, 37, -8, 0), (65*p+2.3, 47, 37, -8, 0),
                     (65*p+16.1, 15, 10, -8, 0)], champagne)
        return
    for j, r, d, h in ((4, 74, 61, 2), (16, 79, 65, 3.5),
                        (27, 60, 49, 1.9), (33, 60, 49, 1.9),
                        (43, 82, 67, 4), (50, 75, 61, 2.2)):
        hull(okrag, [(j*p-1, r, d, 0, 0), (j*p-1+h, r, d, 0, 0)], champagne)
        if j in (16, 43):
            hull(okrag, [(j*p-2.45, r-2, d-2, 0, 0),
                         (j*p-.9, r-2, d-2, 0, 0)], strip)
    for i in range(8):
        a = (i+.5)*pi/4
        os = [((w+1)*cos(a), (d+1)*sin(a), z) for z, w, d, x, y in warstwy]
        wtz_zebro(os, 5, 5, bone)
        if not i % 2:
            wtz_zebro([(x+2.6*cos(a), y+2.6*sin(a), z) for x, y, z in os], 1.3, 1.3, soft)
    # Ogród obserwacyjny nad rotundą.
    hull(okrag, [(65*p-.7, 47, 37, -8, 0), (65*p+2.3, 47, 37, -8, 0)], champagne)
    hull(okrag, [(65*p+2, 36, 27, -8, 0), (65*p+10, 31, 23, -8, 0),
                 (65*p+14, 14, 10, -8, 0)], szklo_ogrodu)
    for i in range(6):
        a = i*pi/3
        line([(-8+rx*cos(a), ry*sin(a), 65*p+z)
              for rx, ry, z in ((37, 28, 2), (32, 24, 10), (14, 10, 14))], 1.7, brass)
    drum(-8, 0, 65*p+13.5, 15, 2.6, porcelain, 14, sy=.76)
    wtz_maszt(42, -4, 58*p-1, 32)
    wtz_wejscie(0, 57, 29)



def wtz_brama(lod):
    # Dwie klatki po przeciwnych stronach prześwitu i poprzeczne ogrody.
    p = PIETRO_TN
    roundbox(0, 0, 0, 186 if lod else 182, 106 if lod else 102, 9*p,
             champagne if lod else glazing, 27 if lod else 41, 1 if lod else 3)
    for s, m in ((-1, 110), (1, 84)):
        h = m*p
        przekroje = [(8*p, 51*s, 0, 65, 75, 26),
                     (h-15*p, 51*s, 0, 65, 75, 26),
                     (h, 42*s, 0, 44, 64, 18)]
        wtz_korpus(przekroje, glazing, 1 if lod else 3)
        wtz_zebro([((x+s*w/2), 0, z) for z, x, y, w, d, r in przekroje],
                  8.5, 23, porcelain)
        if lod:
            block(42*s, 0, h-.5, 46, 61, 8.5, porcelain)
            if s < 0:
                block(42*s, -14, h+7.5, 2.6, 2.6, 14.5, steel)
            continue
        for t in (-1, 1):
            os = [(x+s*(w/2-r), t*d/2, z) for z, x, y, w, d, r in przekroje]
            wtz_zebro(os, 5.2, 6, champagne)
            wtz_zebro([(x, y+t*3, z) for x, y, z in os], 1.65, 1.3, strip)
        for j in range(17, m-15, 13):
            roundbox(s*51, 0, p*j-1, 70, 80, 2.45, porcelain, 28, 2)
        roundbox(42*s, 0, h-.75, 49, 69, 3.75, porcelain, 20, 2)
        roundbox(42*s, 0, h+2.9, 47, 67, 1.15, brass, 19, 2)
        wtz_dach(42*s, -6, h+4, 25, 30)
        wtz_maszt(42*s, -14, h+9, 13 if s < 0 else 8)
    for j in (38, 73):
        z = j*p
        block(0, 0, z, 63, 24, 5*p, glazing)
        if not lod:
            for h in (z, z+5*p):
                block(0, 0, h-1.6, 70, 30, 2.6, porcelain, 3)
            for s in (-1, 1):
                block(0, s*12.3, z+1, 42, .94, 1.6, strip)
                for i in range(-2, 3):
                    block(i*8, s*12, z, 1.12, 1.44, 5*p, brass)
    if lod:
        return
    roundbox(0, 0, 9*p-.75, 188, 108, 4, porcelain, 44, 3)
    roundbox(0, 0, 9*p+3.1, 180, 101, 1.1, foliage, 41, 3)
    # Słońce na masce dwukondygnacyjnego wejścia.
    block(0, 51, 13, 30, 6, 17, graphite, 2)
    znak(0, 54.1, 22, 16, enamel)
    wtz_wejscie(0, 51, 38)


def wtz_zenit(lod):
    # Smukła dominanta o uskokowym profilu. Filar akcentuje każde cofnięcie
    # fasady. Układ świateł wyznacza ciąg komunikacji aż do zwieńczenia.
    p = PIETRO_TN
    profil = [(0, 142, 113), (42, 142, 113), (51, 105, 88),
              (129, 105, 88), (138, 76, 64), (165, 76, 64), (177, 42, 37)]
    wtz_korpus([(j*p, 0, 0, w, d+(3.2 if lod else 0), d*.33) for j, w, d in profil],
               glazing, 1 if lod else 4)
    h = p*177
    if lod:
        # W dalekiej bryle oba boczne żebra dzielą jeden przekrój.
        hull([(-1,-1), (1,-1), (1,1), (-1,1)],
             [(j*p, w/2+5, 11, 0, 0) for j, w, d in profil], porcelain)
        block(0, 0, h-.5, 38, 34, 17, champagne)
        block(0, 0, h+16, 16, 16, 11, porcelain)
        block(0, 0, h+26, 2.5, 2.5, 20, steel)
        return
    for s in (-1, 1):
        grzbiet = [(s*w/2, 0, j*p) for j, w, d in profil]
        wtz_zebro(grzbiet, 10, 22, porcelain)
        wtz_zebro([(x+s*5, 0, z) for x, y, z in grzbiet], 2.8, 5, brass)
        wtz_zebro([(x+s*6.5, 0, z) for x, y, z in grzbiet], 1.8, 1.85, strip)
        # Na obu fasadach smukłe miecze po bokach osi windy ekspresowej.
        for t in (-1, 1):
            os = [(t*(w/2-d*.33), s*d/2, j*p) for j, w, d in profil]
            wtz_zebro(os, 6.7, 7, porcelain)
            wtz_zebro([(x, y+3.5*s, z) for x, y, z in os], 1.9, 1.4, strip)
        wtz_zebro([(0, s*d/2, j*p) for j, w, d in profil], 3.5, 4.5, brass)
    block(0, 0, h-.5, 38, 34, 17, champagne, 7)
    block(0, 32, 152*p-11, 27, 8, 22, graphite, 2)
    znak(0, 36.1, 152*p, 15.6, enamel)
    for j, w, d in ((8,142,113), (24,142,113), (42,142,113), (51,105,88),
                    (78,105,88), (105,105,88), (129,105,88), (138,76,64),
                    (165,76,64)):
        roundbox(0, 0, j*p-.8, w+6, d+6, 2.5, champagne, d*.33+3, 3)
    for j, w, d in ((42,142,113), (129,105,88), (165,76,64)):
        roundbox(0, 0, j*p-3.1, w+4, d+4, 2.6, soft, d*.33+2, 3)
    # Najwyższą kondygnację zamyka latarnia pomiędzy mosiężnymi lamelami.
    block(0, 0, h+1, 39, 35, 12.5, glazing, 7)
    for s in (-1, 1):
        block(s*16, 0, h-4, 4, 25, 24, brass, 1)
        block(0, s*17.6, h+3, 18, .77, 7.25, strip)
    drum(0, 0, h+16, 14, 11, porcelain, 12, 6)
    wtz_maszt(0, 0, h+26.5, 19.5)
    wtz_wejscie(0, 56.5, 49)



def wtz_szklarnia(x, y, z, w, d, h):
    # Przeszklona kolebka o osi Y. Podwyższona ścianka mieści ogród.
    p = [(w/2, 0)]+[(w*.5*cos(i*pi/8), h*.4+h*.6*sin(i*pi/8)) for i in range(9)]
    p.append((-w/2, 0))
    n = len(p)
    v = [(x+u, y+b, z+t) for b in (-d/2, d/2) for u, t in p]
    emit(v, [tuple(range(n)), tuple(reversed(range(n, 2*n)))]
         + [(i, n+i, n+(i+1) % n, (i+1) % n) for i in range(n)], szklo_ogrodu)
    for s in (-1, 0, 1):
        # Jedna łukowa rama z ciągłym profilem, wspólne wierzchołki na szwach.
        obrys = [(x+u*(1+k*.05), y+s*d/2+b, z+t+(t-h*.4)*k*.055)
                 for u, t in p for k, b in ((-1,-.4), (1,-.4), (1,.4), (-1,.4))]
        f = [(3,2,1,0), tuple(range(4*n-4,4*n))]
        for i in range(n-1):
            for j in range(4):
                a, b = 4*i+j, 4*i+(j+1) % 4
                f.append((a, b, b+4, a+4))
        emit(obrys, f, brass)
    for s in (-1, 1):
        block(x+s*w/2, y, z+1, 1.1, d, .86, strip)


def wtz_kaskada(lod):
    # Skrzydło ogrodowe schodzi schodami ku słońcu po obu stronach ulicy.
    p = PIETRO_TN
    for j in range(6):
        w, d = 172-21*j, 127-11*j
        x, y = 86.5-w/2, d*.5-63
        z = j*12*p
        h = z+12*p
        if lod:
            # Z góry widać zielone tarasy schodzące wokół wieży. Zachowujemy
            # ich kolor także po usunięciu szklarni i cienkich gzymsów.
            a, b, r = w/2+1, d/2+1, d*.18
            obrys = [(-a+r, -b), (a-r*.35,-b+r*.35), (a,b-r), (a-r,b),
                     (-a+r,b), (-a,b-r), (-a,-b+r)]
            if j > 3:
                del obrys[0]
                obrys[-1] = (-a, -b)
            hull(obrys, [(max(0,z-.7), 1, 1, x, y), (h, 1, 1, x, y)], glazing)
            if j < 5:
                block(x, y, h-1, w-r, d-r*.52, 2.42, foliage)
            continue
        roundbox(x, y, max(0, z-.7), w, d, 12*p+(.7 if j else 0), glazing, d*.28, 3)
        roundbox(x, y, h-2.7, w+9, d+9, 3.1, porcelain, d*.28+4.5, 3)
        roundbox(x, y, h+.3, w+1, d+1, 1.12, foliage, d*.28+.5, 3)
        roundbox(x, y, h-4.1, w+5, d+5, 1.5, brass, d*.22+2.5, 1)
        for k in (-1, 1):
            block(x+k*(w*.5-d*.28)*.83, y+d*.5, z, 2.8, 3.4, 12*p-3, champagne)
        block(x, y+d*.5+3.1, h-3.8, w-d*.56, 1.3, 1.07, soft)
        if j % 2 == 0:
            wtz_szklarnia(x-w*.5+10.5, y, h+1.3, 16, d*.41, 12)
    if lod:
        block(83, -24, 0, 13, 26, 72*p+4, porcelain)
        block(53, -29, 72*p-.5, 46, 51, 30.95, champagne)
        return
    block(83, -24, 0, 13, 26, 72*p+4, porcelain, 5)
    block(89.5, -24, 8, 1.8, 9.7, 72*p-12, graphite)
    block(90.5, -24, 13, 1.25, 2.7, 72*p-20, strip)
    roundbox(53, -29, 72*p+1.1, 44, 49, 21, glazing, 16, 3)
    roundbox(53, -29, 72*p+22, 49, 53, 3.1, champagne, 19, 3)
    wtz_dach(53, -29, 72*p+25, 27, 24)
    wtz_wejscie(.5, 64, 46)


def wtz_obrec(x, z, rx, rz, r, d, m, n):
    # Pierścień nośny z prześwitem przez całą głębokość budynku.
    v = [(x+w*cos(2*pi*i/n), y, z+h*sin(2*pi*i/n))
         for y in (-d/2, d/2) for w, h in ((rx, rz), (r, r)) for i in range(n)]
    f = []
    for i in range(n):
        j = (i+1) % n
        f.extend(((i, j, j+n, i+n), (i+2*n, i+3*n, j+3*n, j+2*n),
                  (i, i+2*n, j+2*n, j), (i+n, j+n, j+3*n, i+3*n)))
    emit(v, f, m)


def wtz_okulus(lod):
    # Rozszerzenie zaokrąglonego trzonu w górną galerię z prześwitem.
    p = PIETRO_TN
    profil = [(0, -6, 0, 139, 112, 42), (p*23, -6, 0, 139, 112, 42),
              (p*37, 2, 0, 85, 78, 35), (p*87, 2, 0, 85, 78, 35),
              (p*99, 2, 0, 108, 65, 24)]
    if lod:
        profil = [(z, x, y, w+2, d+3, r) for z, x, y, w, d, r in profil]
    wtz_korpus(profil, glazing, 1 if lod else 4)
    wtz_obrec(2, 385, 58, 61, 26 if lod else 27, 64, glazing, 12 if lod else 24)
    if lod:
        hull([(-1,-1), (1,-1), (1,1), (-1,1)],
             [(z, w/2+4, 9.5, x, 0) for z, x, y, w, d, r in profil], porcelain)
        block(2, 0, 435, 49, 55, 29.45, champagne)
        return
    wtz_obrec(2, 385, 32, 32, 26, 69, porcelain, 24)
    wtz_obrec(2, 385, 27, 27, 24, 67, strip, 24)
    for s in (-1, 1):
        os = [(x+w*s/2, 0, z) for z, x, y, w, d, r in profil]
        os.extend([(2+s*58, 0, 385), (2+s*50.3, 0, 415.5),
                   (2+s*29, 0, 437.8), (2+s*20, 0, 445)])
        wtz_zebro(os, 8.5, 19, porcelain)
        wtz_zebro([(x+s*4.4, 0, z) for x, y, z in os], 1.7, 4.4, strip)
        os = [(x, s*d/2, z) for z, x, y, w, d, r in profil]
        wtz_zebro(os, 11, 6, champagne)
        wtz_zebro([(x, y+s*3, z) for x, y, z in os], 2.6, 1.42, brass)
    for j in (46, 61, 76):
        roundbox(2, 0, j*p, 91, 84, 2.3, champagne, 38, 3)
    for z, x, y, w, d, r in profil[1:]:
        roundbox(x, y, z-1.6, w+9, d+9, 3.3, porcelain, r+4.5, 3)
        roundbox(x, y, z-3, w+6, d+6, 1.5, soft, r+3, 3)
    roundbox(2, 0, 437, 64, 69, 4.7, porcelain, 16, 3)
    roundbox(2, 0, 441, 49, 55, 15, glazing, 19, 3)
    roundbox(2, 0, 455.5, 55, 61, 3.8, champagne, 22, 3)
    wtz_dach(2, -7, 459, 28, 22)
    wtz_wejscie(-6, 56, 45)


def zestaw_wiez_tn():
    modele = (('Skrzydło', wtz_skrzydlo), ('Latarnia', wtz_latarnia),
              ('Brama', wtz_brama), ('Zenit', wtz_zenit),
              ('Kaskada', wtz_kaskada), ('Okulus', wtz_okulus))
    for i, (nazwa, buduj) in enumerate(modele):
        for lod in (False, True):
            station(f'Wieza-{i}' + ('-LOD' if lod else ''), nazwa)
            buduj(lod)
            section('TN  /  ' + nazwa + (' z daleka' if lod else ''), 'wieza', 'wieza')
