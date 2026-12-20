"""Nabrzeże pracownicze R01. Wykonuje porty-ringu-c.py przed nawinięciem łuku.

Współrzędne w rozwinięciu kanału. W stronę stoczni patrzy elewacja +Y.
Dwie przerwy między tarasami wypadają dokładnie naprzeciw pochylni.
"""

def galeria():
    from math import pi, cos, sin, sqrt

    def pas(x, y, z, w, d, h, m, r):
        roundbox(x, y, z, w, d, h, m, r, 3)

    def wieza(x, y, w, d, pietra, znak, numer):
        # Łuk konstrukcyjny jednego boku łączy się stycznie z pionem.
        # Wszystkie moduły fasady mają wspólną siatkę na krzywiźnie.
        r = min(w, d)*.407
        z = -200
        krok = 109
        pas(x, y, z-30, w+189, d+189, 82, porcelain, r+90)
        pas(x, y, z+48, w+159, d+159, 42, brass, r+78)
        pas(x, y, z+90, w+105, d+105, 12, soft, r+51)
        z += 102
        liczba = min(pietra-3, 10 if pietra>18 else 7)

        def profil(j, offset=0):
            t = max(0, 1+(j-pietra)/liczba)
            ubytek = .632*w*(1-sqrt(1-t*t*.978))
            wx = w-ubytek
            xx = x+znak*ubytek/2
            rr = min(r, wx*.425)
            punkty = []
            for k,(u,v) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
                for i in range(4):
                    a = pi*(k+i/3)/2
                    punkty.append((xx+u*(wx/2-rr)+(rr+offset)*cos(a),
                                   y+v*(d/2-rr)+(rr+offset)*sin(a),z+j*krok))
            return punkty,xx,wx,rr

        krzywa = []
        dol,xx,wx,rr = profil(0)
        for j in range(pietra):
            b = z + j*krok
            taras = j%6==0 and j < pietra-liczba
            wys = 46 if taras else 12
            pas(xx,y,b,wx+2*wys,d+2*wys,21 if taras else 9,
                porcelain if taras or j%3==0 else brass,rr+wys)
            if taras:
                pas(xx,y,b+21,wx+72,d+72,7,brass,rr+36)
            gora,xx,wx,rr = profil(j+1)
            if j+1>=pietra-liczba:
                krzywa.append((xx-znak*(wx/2+12), y, b+krok))
            emit(dol+gora, [(k,(k+1)%16,(k+1)%16+16,k+16) for k in range(16)],glazing)
            for k in range(16):
                # Kwatery w narożnikach idą po łuku razem ze szkłem.
                a,c=dol[k],dol[(k+1)%16]
                f,g=gora[k],gora[(k+1)%16]
                dx,dy=c[0]-a[0],c[1]-a[1]
                dl=sqrt(dx*dx+dy*dy)
                ex,ey=dy/dl,-dx/dl
                def pkt(t, h, dystans):
                    return tuple((1-h)*(a[u]*(1-t)+c[u]*t)+h*(f[u]*(1-t)+g[u]*t)+
                                 dystans*(ex,ey,0)[u] for u in range(3))
                ile=max(1,round(dl/106))
                for i in range(ile):
                    t=i/ile
                    szer=4/dl
                    emit([pkt(t,0,3),pkt(t+szer,0,3),pkt(t+szer,1,3),pkt(t,1,3)],
                         [(0,1,2,3)],champagne)
                    q = (j*17+numer*19+k*7+i*13)%43
                    if q<13 and not (k in (7,15) and j==pietra-1):
                        l,t2=t+.09/ile,t+.90/ile
                        lo=.29 if taras else .14
                        hi=lo+(.24 if q>3 else .46)
                        emit([pkt(l,lo,2),pkt(t2,lo,2),pkt(t2,hi,2),pkt(l,hi,2)],
                             [(0,1,2,3)],soft)
            dol=gora
        z+=pietra*krok

        # Szachty wind na nieruchomym boku. Za wystającym kręgosłupem
        # krótkie płetwy celowo przecinają białe wstęgi elewacji.
        xx = x+znak*w/2
        block(xx, y, -157, 125, d*.41, z+184, porcelain, 44, 18)
        block(xx+znak*57, y, -126, 28, d*.245, z+112, graphite, 8)
        block(xx+znak*73, y, -116, 10, 23, z+73, brass)
        for j in range(pietra):
            block(xx+znak*74, y+68, -68+krok*j, 18, 19, 51, strip if j%4 else steel)
        for s in (-1, 1):
            filar = xx-znak*(r+7)
            punkty = [(filar, y+s*(d/2+5), -130)]
            for j in range(pietra-liczba,pietra+1):
                punkty.append((xx-znak*(profil(j)[3]+7), y+s*(d/2+5), z+(j-pietra)*krok))
            line(punkty,33,porcelain,32)
            line([(u,v+s*18,h) for u,v,h in punkty],12,brass,6)
            line([(x-znak*(w/2+26), y+s*d*.136, -126)] +
                 [(px, py+s*d*.136, pz) for px, py, pz in krzywa],
                 27, brass, 34)
        # Punkt widokowy i maszynownia dachu.
        xx = x+znak*(w-wx)/2
        pas(xx, y, z-1, wx+66, d+71, 37, porcelain, rr+30)
        pas(xx, y, z+36, wx+16, d+20, 13, brass, rr+7)
        pas(xx, y, z+49, wx-26, d-33, 17, steel, rr-8)
        block(xx, y-74, z+66, wx*.75, d*.43, 74, champagne, 42, 18)
        for j in (-1, 0, 1):
            block(xx+60*j, y-74, z+140, 38, d*.28, 17, graphite)
        if pietra > 18:
            for a in (-1, 1):
                h = 114 + 62*a
                drum(xx+64*a, y-151, z+133, 11, h, porcelain, 6, 6)
                drum(xx+64*a, y-151, z+133+h, 9, 14, alert, 6)
        section('TN  /  Wieża ' + str(numer).zfill(2))

    def lacznik(a, b, z):
        # Przeszklona przeprawa, z niezależnym pasem nośnym pod podłogą.
        x0, y0 = a
        x1, y1 = b
        dl = sqrt((x1-x0)**2 + (y1-y0)**2)
        ux, uy = (x1-x0)/dl, (y1-y0)/dl
        def pkt(t, v, h):
            return (x0 + ux*t - uy*v, y0 + uy*t + ux*v, z+h)
        for h, w, d, m in ((-6,177,49,graphite), (22,210,24,brass), (103,185,138,glazing),
                           (170,203,13,soft), (195,224,38,porcelain), (219,157,12,steel)):
            beam(pkt(0,0,h), pkt(dl,0,h), w, m, d)
        n = max(4, round(dl/164))
        for j in range(n):
            for s in (-1, 1):
                p = (32,163) if j%2 else (163,32)
                beam(pkt(j*dl/n, s*95, p[0]), pkt((j+1)*dl/n, s*95, p[1]), 14, champagne)
                if j%3 != 1:
                    beam(pkt((j+.2)*dl/n, s*94, 97), pkt((j+.7)*dl/n, s*94, 97), 5, soft, 32)

    def boskiet(x, y, z, w, d, n):
        # Taras tlenowy z obramowaniem i dwurzędowym ogrodem hydroponicznym.
        pas(x, y, z-5, w, d, 54, champagne, d*.42)
        pas(x, y, z+49, w-38, d-38, 17, lawn, d*.36)
        for i in range(n):
            q = (i*37 + int(x)) % 71
            u = x+(i-(n-1)*.5)*(w-d)/(n-1)
            v = y+(-1 if i%2 else 1)*(32+q*.5)
            h = 88+q
            drum(u, v, z+66, 10, h*.44, graphite, 5, 6)
            drum(u, v, z+66+h*.32, h*.35, h*.43, foliage, 7, h*.44)
            drum(u, v, z+66+h*.75, h*.44, h*.47, lawn if q%3 else foliage, 7, h*.16)

    def podium(x, w):
        # Korpus pod galerią i dwie cofnięte kondygnacje z podcieniem.
        y = -3790
        for z, dx, dy, d, h, m, r in (
                (-820, 0, 0, 3690, 268, graphite, 345),
                (-554,-56, 0, 3620, 72, bone, 315),
                (-482,-66, 0, 3600, 32, champagne, 315),
                (-450,-290,-64,3260,179, glazing, 281),
                (-299,-113,-48,3447,17,brass,362),
                (-282,-24,-48,3530, 67, porcelain, 409),
                (-215,-124,-48,3430, 26, brass, 353),
                (-189,-161,-48,3392, 18, slab, 340)):
            pas(x, y+dy, z, w+dx, d, h, m, r)
        n = round((w-750)/189)
        for i in range(n):
            xx = x+(i-(n-1)/2)*(w-750)/n
            block(xx, -1957, -765, 141, 62, 177, steel, 11)
            block(xx, -1920, -708, 108, 13, 66, void)
            block(xx, -1913, -659, 89, 11, 12, aqua if i%5==1 else strip)
            beam((xx,-2050,-481), (xx,-2125,-270), 37, porcelain, 48)
            block(xx,-2084,-304,103,20,11,soft)
            block(xx,-2168,-443,156,15,74,soft if i%4!=3 else brass)
            for a in (-1,0,1):
                block(xx+a*60,-2151,-450,7,17,149,champagne)
            # Dwie balustrady, niższa osłania otwarty ciąg pieszy,
            # druga wyznacza krawędź ogrodu na dachu hali.
            for v,h in ((-2009,-450),(-2156,-171)):
                for a in (-1,1):
                    block(xx+a*46,v,h,9,10,75,brass)
                block(xx,v,h+67,(w-750)/n,13,9,champagne)
                block(xx,v,h+30,(w-750)/n,10,6,steel)
            if i%3==0:
                block(xx,-2067,-264,91,16,16,strip)
        for s in (-1,1):
            # Boczne przejście dla pasażerów wahadłowca.
            for j in range(7):
                xx = x+s*(w/2-79)
                yy = y-1170+j*367
                block(xx,yy,-453,101,49,180,porcelain,12)
                block(xx,yy+153,-341,34,217,27,strip)
        section('TN  /  Pasaż i podcienie')

    def oranzeria(x, y, dl, r):
        # Kolebka szklana z cienkimi dźwigarami i świetlikiem kalenicowym.
        z = -35
        pas(x,y,-178,dl+165,2*r+159,154,porcelain,131)
        pas(x,y,-66,dl+176,2*r+170,26,brass,129)
        pas(x,y,-158,dl+174,2*r+168,73,glazing,133)
        def p(i, od, dod=0):
            a = pi*i/12
            return (x+od, y+(r+dod)*cos(a), z+(r+dod)*sin(a))
        for i in range(12):
            emit([p(i,-dl/2), p(i+1,-dl/2), p(i+1,dl/2), p(i,dl/2)],
                 [(0,1,2,3)], glazing)
            if i%2 == 0:
                beam(p(i,-dl/2,4),p(i,dl/2,4),9,brass)
        for i in (-1,1):
            t = i*dl/2
            emit([p(k,t) for k in range(13)],
                 [tuple(range(13)) if i==1 else tuple(range(12,-1,-1))], glazing)
        n = round(dl/143)
        for j in range(n+1):
            t = dl*(j/n-.5)
            line([p(i,t,5) for i in range(13)],11 if j%3 else 23,
                 brass if j%3 else champagne)
            if j<n:
                for s in (-1,1):
                    block(x+t+dl/n*.5,y+s*(r+86),-152,dl/n*.8,11,45,
                          soft if j%4 else graphite)
        block(x,y,z+r-22,dl+37,87,52,porcelain,37)
        block(x,y,z+r+30,dl+25,31,9,champagne)

    def rotunda(x,y,w,d,h):
        # Panoramiczne foyer i galeria nad nim. Witryny i lampy
        # idą za krzywizną balustrady, także na końcach tarasu.
        r=min(w,d)*.425
        for z,add,wys,m in (
                (-619,43,186,titan),(-433,83,42,champagne),(-391,71,12,brass),
                (-379,0,h,glazing),(h-379,67,13,brass),(h-366,85,42,porcelain),
                (h-324,69,9,soft),(h-315,52,18,champagne),(h-297,26,16,slab)):
            pas(x,y,z,w+add*2,d+add*2,wys,m,r+add)
        for s in (-1,1):
            def punkt(i, offset):
                a=pi*i/22
                return (x+s*(w*.5-r+(r+offset)*sin(a)),y+d*.5-r+(r+offset)*cos(a))
            for j in range(11):
                u,v=punkt(j,7)
                u1,v1=punkt(j+1,7)
                block(u,v,-379,14,14,h,champagne)
                if j%4!=3:
                    beam((u,v,-332),(u1,v1,-332),10,soft,66)
                u,v=punkt(j,64)
                u1,v1=punkt(j+1,64)
                block(u,v,-403,9,9,82,steel)
                beam((u,v,-325),(u1,v1,-325),11,brass)
        n=max(1,round((w-2*r)/117))
        krok=(w-2*r)/n
        for j in range(n):
            u=x+(j-(n-1)/2)*krok
            block(u,y+d*.5+7,-379,17,14,h,champagne)
            block(u,y+d*.5+10,-341,krok*.81,9,54,soft if j%4 else brass)
            block(u,y+d*.5+64,-403,9,9,82,steel)
        block(x,y+d*.5+64,-325,w-2*r,11,11,brass)

    for x,w in ((-7020,4270),(0,2730),(7020,4270)):
        podium(x,w)
    # Dodatkowe wieże cofnięte daleko za promenadę i za obrys podejścia.
    # Na przedłużeniu osi obu pochylni pozostaje otwarcie widokowe.
    for s in (-1,1):
        rotunda(s*1860,-4680,829,1300,110)
        rotunda(s*4450,-4810,715,1260,110)
    section('TN  /  Foyer ogrodów i galerie panoramiczne')
    wieza(-7680,-4510,833,890,27,-1,1)
    wieza(-5660,-4360,666,724,20, 1,2)
    wieza(-6480,-2740,790,664,12, 1,3)
    wieza(-570, -4660,643,843,21,-1,4)
    wieza( 650, -4280,616,920,14, 1,5)
    wieza( 5590,-4610,703,760,16,-1,6)
    wieza( 7450,-4080,890,814,25, 1,7)
    wieza( 6240,-2890,694,649,10,-1,8)
    wieza(-1860,-4680,633,811,16,-1,9)
    wieza(-4450,-4810,570,799,12,-1,10)
    wieza( 1860,-4680,648,887,19, 1,11)
    wieza( 4450,-4810,567,770,11,-1,12)
    for a,b,z in (
            ((-7680,-4510),(-5660,-4360),681),
            ((-7680,-4510),(-5660,-4360),1553),
            ((-5660,-4360),(-6480,-2740),463),
            ((-570,-4660),(650,-4280),1008),
            ((-570,-4660),(650,-4280),354),
            ((-1860,-4680),(-570,-4660),730),
            ((-5660,-4360),(-4450,-4810),463),
            ((650,-4280),(1860,-4680),571),
            ((4450,-4810),(5590,-4610),354),
            ((5590,-4610),(7450,-4080),1117),
            ((5590,-4610),(7450,-4080),463),
            ((6240,-2890),(7450,-4080),354)):
        lacznik(a,b,z)
    section('TN  /  Łączniki między wieżami')
    oranzeria(0,-3280,1930,311)
    oranzeria(-8000,-3060,1240,279)
    oranzeria(7910,-2870,1440,260)
    for x, y, w, d, n in (
            (-8080,-2430,1340,324,9),(-5500,-2930,582,277,4),
            (-6720,-5170,2250,352,12),(-6690,-3710,1380,289,9),
            (0,-2460,1950,353,13),(0,-5250,1220,273,7),
            (6080,-2325,1230,271,8),(8010,-2325,1360,271,10),
            (7800,-4930,1600,370,12),(5510,-3510,580,314,4)):
        boskiet(x,y,-171,w,d,n)
    section('TN  /  Oranżerie i ogrody tlenowe')

    # W obu osiach pochylni pozostaje obniżona, otwarta promenada.
    # Drobny rytm lamp na krawędziach ułatwia ocenę prędkości z pokładu.
    for x in (-3110,3110):
        for i in range(-2,3):
            u = x+i*696
            block(u,-3800,-814,690,3540,164,graphite,52,12)
            block(u,-3800,-650,664,3510,45,patina,50)
            block(u,-3780,-605,636,3465,13,slab,38)
            for j in range(8):
                block(u,-2260-j*423,-592,582,391,9,
                      bone if abs(i)==1 and j%4 else titan,20)
                for k in (-1,1):
                    block(u+k*303,-2260-j*423,-592,13,222,10,
                          soft if (j+i)%4==0 else brass)
            block(u,-2030,-755,638,43,134,graphite)
            block(u,-1997,-676,287,28,16,soft)
            for s in (-1,1):
                block(u+s*264,-2170,-588,34,37,106,graphite)
                block(u+s*264,-2170,-485,57,51,17,strip)
        for j in range(3):
            for s in (-1,1):
                beam((x+s*638,-3340-j*340,-571),(x,-3160-j*340,-571),19,brass,13)
        for s in (-1,1):
            x0=x+s*1300
            for j in range(3):
                v=-2570-j*497
                pas(x0,v,-591,672,430,53,porcelain,173)
                pas(x0,v,-538,617,381,12,brass,161)
                pas(x0,v,-526,581,349,17,foliage,148)
                for k in range(5):
                    drum(x0+105*(k-2),v+54*(-1)**k,-509,63,
                         34+((j*23+k*11)%34),lawn,8,47)
        for j in range(3):
            u=x+(j-1)*694
            pas(u,-4980,-590,611,851,48,champagne,142)
            pas(u,-4980,-542,533,770,33,glazing,128)
            for i in range(4):
                block(u,-5210+157*i,-509,507,14,17,brass)
    section('TN  /  Niskie promenady naprzeciw pochylni')
