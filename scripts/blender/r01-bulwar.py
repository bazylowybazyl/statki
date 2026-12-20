"""Bulwar Korony. Wspólny przekrój trzech segmentów na górnym tarasie.
Lokalna posadzka wejściowa na z = 14 m. Jezdnię z fundamentem wstawia gra
w puste światło od y = −453 do −400. Zewnętrzna balustrada patrzy w +Y.
"""

bul21_L = 945.54
bul21_Z = 4*PIETRO_TN


def bul21_czesc(i, kod, nazwa, rodzaj='nosne'):
    section(f'TN  /  Bulwar {i}  /  {nazwa}', f'b{i}-{kod}', rodzaj)


def bul21_profil(os, profil, m):
    """Przekrój pionowy na zaokrąglonym planie. Kolejność osi od lewej."""
    v = []
    n = len(profil)
    for i, (x, y, z) in enumerate(os):
        x0, y0, _ = os[max(0, i-1)]
        x1, y1, _ = os[min(len(os)-1, i+1)]
        d = math.hypot(x1-x0, y1-y0)
        nx, ny = (y0-y1)/d, (x1-x0)/d
        v.extend((x+nx*u, y+ny*u, z+h) for u, h in profil)
    f = [tuple(reversed(range(n))), tuple(range(len(v)-n, len(v)))]
    for j in range(0, len(v)-n, n):
        for i in range(n):
            a, b = j+i, j+(i+1) % n
            f.append((a, b, b+n, a+n))
    emit(v, f, m)


def bul21_pas(os, r, a, b, m, d=0):
    bul21_profil(os, [(d-r,a), (d+r,a), (d+r,b), (d-r,b)], m)


def bul21_kolebka(os, r, h, lod):
    # Okap obejmuje dolną linię szyb. Co druga łukowa rama jest mosiężna.
    if lod:
        bul21_profil(os, [(r,-1), (.81*r,.68*h), (0,h), (-.81*r,.68*h), (-r,-1)],
                     szklo_ogrodu)
        return
    def luk(w, g):
        return [(w,-.6)]+[(w*cos(i*pi/7), g*(.32+.68*sin(i*pi/7))) for i in range(8)]+[(-w,-.6)]
    bul21_profil(os, luk(r, h), szklo_ogrodu)
    for i, (x, y, z) in enumerate(os):
        a = os[max(0, i-1)]
        b = os[min(len(os)-1, i+1)]
        l = math.hypot(b[0]-a[0], b[1]-a[1])
        u = 1.15 if i % 3 == 0 else .58
        dx, dy = u*(b[0]-a[0])/l, u*(b[1]-a[1])/l
        bul21_profil([(x-dx,y-dy,z), (x+dx,y+dy,z)], luk(r+1.17, h+1.3),
                     champagne if i % 2 else brass)
    for s in (-1, 1):
        bul21_pas(os, 1.12, 1.55, 3.73, strip if s > 0 else soft, r*s)
    bul21_pas(os, .84, h*.977, h+.41, brass)


def bul21_gaj(x, y, z, ile, krok, klucz):
    for i in range(ile):
        k = (37*i+klucz*19) % 29
        h = skala_tn['drzewoMin']+(skala_tn['drzewoMax']-skala_tn['drzewoMin'])*k/28
        r = h*(.26+.034*(i % 3))
        X, Y = x+(i-(ile-1)/2)*krok, y+1.15*sin(klucz+i*3)
        nasadzenie(X,Y,z,2.52*r,h,k)


def bul21_aleja(i, balkony, lod):
    L, z = bul21_L, bul21_Z
    # Te same dwa profile na obu zakończeniach każdego modułu.
    block(0,-204,-48,L,392,z+44.5,glazing)
    block(0,-199.5,z-3.75,L,401,3.75,bone)
    if lod:
        block(0,1.5,z-5.6,L,5,2.4,soft)
    else:
        block(0,-2.5,z-6.55,L,12,3,patina)
        block(0,3.3,z-5.67,L,1.8,1.67,strip)
        block(0,-41,z-.2,L,8,.62,brass)
        block(0,-392,z-.2,L,2,.48,brass)
        block(0,-4,z+1.65,L,1.44,.78,champagne)
        block(0,-3.3,z+1.72,L,.47,.48,soft)
        for k in range(16):
            x = L*((k+.5)/16-.5)
            block(x,-4,z-.13,1.72,1.72,2.4,patina)
            if k % 2:
                block(x,-4,-12,6,12,26,champagne)
                block(x,2,-7,2.1,1.7,12,strip)
        # Ławki i drzewa kończą się przed zejściami na balkony.
        a = -L/2
        for k, (b, w) in enumerate((*balkony, (L/2, 0))):
            dl = b-w/2-a
            n = max(1, round(dl/212))
            for j in range(n):
                x = a+(j+.5)*dl/n
                szer = dl/n-22
                if szer > 18:
                    roundbox(x,-30,z-.25,szer,14,1.75,foliage,6.8,1)
                    bul21_gaj(x,-30,z+1.45,int(szer/18),17,i*19+k)
            a = b+w/2
    bul21_czesc(i,'aleja','Promenada i oświetlenie')


def bul21_loggia(i, nr, x, w, lod):
    # Płyta nadwieszona nad krawędzią, szklana jadalnia i ogród na dachu.
    z = 6*PIETRO_TN
    if lod:
        hull([(-.5,-39), (.5,-39), (.5,16), (.32,42), (-.32,42), (-.5,16)],
             [(-48,w,1,x,-10), (z+2,w,1,x,-10)], champagne)
    else:
        roundbox(x,-10,-48,w-9,69,30,graphite,21,1)
        roundbox(x,-10,-24,w,80,z+23,glazing,36,2)
        roundbox(x,-10,z-3.4,w+4,84,1.64,strip,38,2)
        roundbox(x,-10,z-2,w+8,88,3.3,porcelain,40,3)
        roundbox(x,-10,z+1.12,w+1,81,1.35,slab,36,2)
        roundbox(x,13,z+2.3,w-67,14,1.48,foliage,6.8,1)
        bul21_gaj(x,13,z+3.71,5,14,nr+i*3)
        block(x,29,z+2, w-86,1.76,1.13,brass)
        for s in (-1, 1):
            X=x+s*(w/2-31)
            beam((X,-13,-43), (X,30,z-6), 7, patina, 6)
            beam((X,-7,-37), (X,31,z-6), 2.2, soft, 2.2)
            block(X,-9,z+2.2,12,33,1.9,champagne)
            # Pochylnie z pasa spacerowego na podniesioną platformę.
            a, b = x+s*(w/2+49), x+s*(w/2-9)
            beam((a,-12,bul21_Z-.8), (b,-12,z+1.55), 12, bone, 2)
            for d in (-1,1):
                beam((a,-12+5.6*d,bul21_Z+.49), (b,-12+5.6*d,z+2.78), .96, brass, 1.14)
    bul21_czesc(i,'loggia-'+str(nr),'Balkon widokowy '+str(nr),'ogrod')


def bul21_przystanek(i, lod):
    # Po miejskiej stronie ulicy niska galeria. Jej wysokość zmienia się
    # w rytmie ogrodów. Obie krawędzie jezdni są na tym samym Z.
    x = (-105, 163, -224)[i]
    w = (430, 339, 275)[i]
    L, z = bul21_L, bul21_Z
    block(0,-505,-48,L,104,z+48,bone)
    h = (9, 6, 12)[i]*PIETRO_TN
    if lod:
        block(x,-509,z-.5,w,63,h-z+18,glazing)
        block(x,-509,h+16,w-18,59,12,szklo_ogrodu)
    else:
        roundbox(x,-509,z-.5,w,66,h-z+1,glazing,24,3)
        roundbox(x,-509,h,w+13,78,3.1,champagne,29,3)
        block(x,-472,h-1.6,w-45,4.7,1.84,strip)
        bul21_kolebka([(x+(w-47)*(k/5-.5),-509,h+3) for k in range(6)], 27, 24, False)
        block(0,-460,z-.2,L,2,.48,brass)
        for s in (-1, 1):
            kraw = x+s*(w/2+21)
            u = (kraw+s*(L/2-14))/2
            dl = abs(kraw-s*(L/2-14))
            roundbox(u,-513,z-.1,dl,52,1.6,foliage,22,2)
            bul21_gaj(u,-526,z+1.47,max(1,int(dl/20)),19,i*7+s)
            bul21_gaj(u,-497,z+1.47,max(1,int(dl/26)),24,i*5+s)
    bul21_czesc(i,'dworzec','Galeria przy przystanku')


def bul21_kladka(i, nr, a, b, z, lod):
    os = [(a[0],a[1],z), (b[0],b[1],z)]
    if lod:
        bul21_pas(os, 11, -2, 14, champagne)
    else:
        bul21_pas(os, 12.5, -2.35, 1, porcelain)
        bul21_pas(os, 10.1, .84, 11.4, glazing)
        bul21_pas(os, 11.6, 11.2, 13.5, brass)
        for s in (-1, 1):
            bul21_pas(os, .75, .41, 1.75, strip, 10.7*s)
        dl = math.hypot(b[0]-a[0], b[1]-a[1])
        n = max(3,round(dl/36))
        for j in range(1, n):
            t = j/n
            x, y = a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])
            block(x, y, z-3, 5, 5, 2, soft)
    bul21_czesc(i,'kladka-'+str(nr),'Kładka '+str(nr),'lacznik')



def bul21_ogrody(lod):
    # Długa palmiarnia na kolumnadzie, zamknięta belwederem przy końcu parku.
    i, p, z = 0, PIETRO_TN, bul21_Z
    n = 4 if lod else 15
    os = [(-440+593*k/n, -165+38*sin(pi*k/n), 14*p) for k in range(n+1)]
    bul21_pas(os, 62, z-14*p-.8, 0, glazing)
    bul21_kolebka(os, 51, 65, lod)
    if not lod:
        bul21_pas(os, 69, -4.5, .28, porcelain)
        bul21_pas(os, 66, -6.5, -4.25, strip)
        for k, (x, y, h) in enumerate(os[1:-1]):
            block(x, y+62, z-.55, 3.4, 7.3, h-z-3.5, brass)
            block(x, y+65, z+2, 1.65, 2.2, h-z-9, soft)
    bul21_czesc(i,'palmiarnia','Palmiarnia nad wspornikami','ogrod')
    # Falista fasada restauracji i ogrodowy dach.
    h = p*27
    n = 3 if lod else 10
    os = [(-410+644*k/n, -315+18*cos(2*pi*k/n), h) for k in range(n+1)]
    bul21_pas(os, 50, z-h-1, 0, glazing)
    if lod:
        bul21_pas(os, 54, -3, 5, foliage)
    else:
        for j in (9, 18, 27):
            bul21_pas(os, 56, j*p-h-3, j*p-h+.75, champagne if j == 27 else brass)
            bul21_pas(os, 1.36, j*p-h-4.43, j*p-h-2.85, soft, 53)
        bul21_pas(os, 53, .58, 2.5, foliage)
        for k in range(10):
            x0, y0, _ = os[k]
            x1, y1, _ = os[k+1]
            bul21_gaj((x0+x1)/2, (y0+y1)/2+26, h+2.35, 3, 17, k)
        bul21_kolebka([(x,y-9,h+2.3) for x,y,_ in os[4:10]], 23, 24, False)
    bul21_czesc(i,'ogrody','Restauracje i ogród na dachu','ogrod')

    x, y = 309, -163
    h = 33*p
    drum(x,y,z-.5,102,h-z+.5,glazing,8 if lod else 20,sy=.84)
    if lod:
        drum(x,y,h-.5,87,36.5,szklo_ogrodu,8,36,.84)
    else:
        for j in (9, 16, 23, 30, 33):
            drum(x,y,j*p-2.4,109,3.8,champagne if j % 3 else brass,18,sy=.84)
            if j in (9, 23, 33):
                drum(x,y,j*p-4.25,106,2.1,strip,18,sy=.84)
        drum(x,y,h+1.25,104,1.65,foliage,18,sy=.84)
        drum(x,y,h+2.7,79,16,szklo_ogrodu,20,71,.84)
        drum(x,y,h+18.4,71,13,szklo_ogrodu,20,34,.84)
        drum(x,y,h+31,35,5,brass,16,sy=.84)
        for k in range(8):
            a = k*pi/4
            line([(x+r*cos(a), y+.84*r*sin(a), h+b)
                  for r,b in ((79,2), (71,18), (34,32))], 2.7, brass)
        for s in (-1, 1):
            block(x+101*s, y, z-.4, 7.25, 16, h-z, patina)
            block(x+105*s, y, z+4, 2, 6, h-z-6, strip)
    bul21_czesc(i,'kopula','Zimowa rotunda','wieza')
    bul21_kladka(i,1,(132,-151),(275,-156),18*p,lod)
    bul21_kladka(i,2,(186,-298),(289,-188),19*p,lod)


def bul21_zatoka(lod):
    # Amfiteatralny ogród z lustrzanym stawem we wnętrzu półksiężyca.
    i, p, z = 1, PIETRO_TN, bul21_Z
    h = 17*p
    n = 5 if lod else 16
    os = [(-354+693*k/n, -266+141*sin(pi*k/n)+19*k/n, h) for k in range(n+1)]
    bul21_pas(os, 69, z-h-1, 0, glazing)
    if lod:
        bul21_pas(os, 72, -3, 4, foliage)
    else:
        bul21_pas(os, 74, -7, -4.4, strip)
        bul21_pas(os, 79, -4.8, .87, porcelain)
        bul21_pas(os, 76, .71, 2.39, foliage)
        for x,y,_ in os[2:-2]:
            bul21_gaj(x,y+47,h+2.25,2,13,int(x))
        for s in (-1, 1):
            bul21_pas(os, 4.65, -25, -22.5, brass, s*69)
            bul21_pas(os, 2.5, -26.6, -24.85, soft, s*69)
    bul21_czesc(i,'luk','Półksiężyc nad kanałem')

    for nr, podzial in enumerate(((.08,.38), (.57,.92))):
        a,b = podzial
        n = 2 if lod else 8
        g = []
        for j in range(n+1):
            t = a+(b-a)*j/n
            g.append((-354+693*t, -266+141*sin(pi*t)+19*t-6, h+1))
        bul21_kolebka(g, 33 if nr == 0 else 41, 46 if nr == 0 else 61, lod)
        bul21_czesc(i,'ogrod-'+str(nr),'Wiszący ogród '+str(nr),'ogrod')

    for nr, (x,y,w,g) in enumerate(((-358,-262,74,26*p), (337,-245,81,35*p))):
        drum(x,y,z-.75,w,g-z+1,glazing,8 if lod else 16,sy=1.04)
        if lod:
            drum(x,y,g-.5,w*.8,24.5,brass,6,w*.44,1.04)
        else:
            for j in (10*p, 21*p, g):
                drum(x,y,j-2.5,w+5,3.5,champagne,16,sy=1.04)
                drum(x,y,j-4,w+3,1.7,soft,16,sy=1.04)
            drum(x,y,g+.84,w+2,1.45,foliage,16,sy=1.04)
            drum(x,y,g+2.1,w*.69,17.4,glazing,16,w*.56,1.04)
            drum(x,y,g+19,w*.62,5,brass,16,w*.44,1.04)
            for s in (-1, 1):
                block(x+s*w, y, z-.7, 9.5, 23, g-z+2, patina, 3)
                block(x+s*(w+4.8), y, z+2.5, 1.6, 9, g-z-4, strip)
        bul21_czesc(i,'altana-'+str(nr),'Altana '+str(nr),'wieza')

    # Środek alei pozostaje otwarty. Kładka przebiega po cięciwie nad stawem.
    drum(0,-295,z-.5,164,1.6,water,7 if lod else 24,sy=.39)
    if not lod:
        drum(0,-295,z-.4,180,1.25,champagne,24,sy=.39)
        for s in (-1, 1):
            roundbox(s*218,-303,z-.3,76,140,1.83,foliage,36,3)
            for k in range(5):
                bul21_gaj(s*218,-345+22*k,z+1.43,3,18,k+i)
        for k in range(13):
            a = pi*k/12
            drum(172*cos(a),-295-67*sin(a),z+.75,2.75,2.1,strip,6)
    bul21_czesc(i,'lustro','Staw i ogrody w podcieniach','ogrod')
    bul21_kladka(i,1,(-330,-273),(315,-251),19*p,lod)



def bul21_belwedery(lod):
    # Cienkie dominanty zdwojonej galerii. Jedna zamknięta złotą latarnią,
    # druga w kształcie żagla z wyginającym się pionem wind.
    i, p, z = 2, PIETRO_TN, bul21_Z
    profil = [(z-1,58,66,-266,-244), (48*p,58,66,-266,-244),
              (58*p,49,60,-274,-244), (65*p,27,43,-293,-244)]
    hull([(cos(j*pi/(4 if lod else 9)), sin(j*pi/(4 if lod else 9)))
          for j in range(8 if lod else 18)], profil, glazing)
    if lod:
        block(-293,-244,65*p-.5,48,61,11,champagne)
    else:
        for s in (-1, 1):
            os = [(b, 6, 12, x+s*w, y) for b,w,d,x,y in profil]
            hull([(-1,-1), (1,-1), (1,1), (-1,1)], os, porcelain)
            hull([(-1,-1), (1,-1), (1,1), (-1,1)],
                 [(b,1.35,3.8,x+6*s,y) for b,w,d,x,y in os], strip)
            hull([(-1,-1), (1,-1), (1,1), (-1,1)],
                 [(b,3.4,4.2,x,y+s*d) for b,w,d,x,y in profil], brass)
        for k in (8,19,30,41,48):
            drum(-266,-244,k*p-1,63,2.4,champagne,16,sy=1.12)
        drum(-293,-244,65*p-1.6,32,3.2,brass,16,sy=1.44)
        drum(-293,-244,65*p+1.4,26,6,szklo_ogrodu,12,22,1.32)
        drum(-293,-244,65*p+7.25,22,3.25,patina,12,sy=1.32)
    bul21_czesc(i,'zagiel','Żagiel','wieza')

    x, y = 137, -279
    h = 67*p
    n = 8 if lod else 20
    hull([(cos(j*2*pi/n),sin(j*2*pi/n)) for j in range(n)],
         [(z-.75,70,76,x,y), (46*p,54,60,x,y), (h,54,60,x,y)], glazing)
    if lod:
        drum(x,y,h-.5,62,24,brass,6,31)
    else:
        for k in (10, 22, 34, 46, 55, 61, 67):
            r = 59+max(0,46-k)*16/42
            drum(x,y,k*p-1.7,r,2.91,champagne,16,sy=1.1)
            if k in (22, 46, 61, 67):
                drum(x,y,k*p-3.49,r-2,1.91,strip,16,sy=1.1)
        for k in range(6):
            a = pi*k/3
            line([(x+r*cos(a), y+(r+6)*sin(a), h0) for r,h0 in ((70,z-.3),(54,46*p),(54,h))],
                 5.2, brass)
        drum(x,y,h+1,60,2,foliage,18)
        drum(x,y,h+2.7,47,16.3,glazing,16,42)
        drum(x,y,h+18.75,47,4.75,brass,16,31)
    bul21_czesc(i,'latarnia','Latarnia','wieza')

    # Oranżeria na niskiej podbudowie tworzy łagodny łącznik z kolejną sekcją.
    n = 2 if lod else 12
    os = [(-427+570*k/n,-125+17*sin(pi*k/n),11*p) for k in range(n+1)]
    bul21_pas(os, 46, z-11*p-1, 0, glazing)
    bul21_kolebka(os, 42, 48, lod)
    if not lod:
        bul21_pas(os, 51, -2.5, 0, porcelain)
        bul21_pas(os, 49, -4.25, -2.2, soft)
        for a,b,h0 in os[1:-1]:
            block(a,b+46,z-.5,4,5,h0-z-2,brass)
    bul21_czesc(i,'oranzeria','Ogród między belwederami','ogrod')

    x, y = 329, -167
    h = 31*p
    roundbox(x,y,z-.8,184,147,h-z+1,glazing,42 if lod else 61,1 if lod else 4)
    if lod:
        block(x-14,y,h-.5,102,76,27.5,szklo_ogrodu)
    else:
        for j in (9,17,25,31):
            roundbox(x,y,j*p-3,193,156,3.9,champagne,65,3)
            block(x,y+76,j*p-4.87,63,3.7,2,strip)
        roundbox(x,y,h+.8,186,149,1.82,foliage,62,3)
        bul21_kolebka([(x-65+17*k,y-8,h+2.4) for k in range(7)], 37, 23.3, False)
        bul21_gaj(x,y+54,h+2.34,6,16,i)
        for s in (-1,1):
            block(x+s*92,y,z-.1,8,18,h-z+3.1,patina,2)
            block(x+s*96,y,z+1,1.51,7.2,h-z-1,strip)
    bul21_czesc(i,'sala','Sala widokowa','wieza')
    bul21_kladka(i,1,(-246,-244),(116,-279),46*p,lod)
    bul21_kladka(i,2,(142,-271),(306,-167),22*p,lod)


def zestaw_bulwaru_tn():
    warianty = (('Palmiarnia', bul21_ogrody, ((-277,176), (302,194))),
                ('Amfiteatr', bul21_zatoka, ((-53,284),)),
                ('Belwedery', bul21_belwedery, ((-326,183), (155,168))))
    for i, (nazwa, buduj, balkony) in enumerate(warianty):
        for lod in (False, True):
            station(f'Bulwar-{i}' + ('-LOD' if lod else ''), nazwa)
            bul21_aleja(i, balkony, lod)
            for nr, (x, w) in enumerate(balkony):
                bul21_loggia(i, nr, x, w, lod)
            bul21_przystanek(i, lod)
            buduj(lod)
