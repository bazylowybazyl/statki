"""Dzielnica pracownicza R01. Poziomy i działki w metrach, przed nawinięciem łuku.
Elewacja +Y patrzy na kanał. W osiach obu pochylni zostają obniżone place.
"""

def galeria():
    from math import pi, cos, sin, sqrt
    baza = TARAS_TN
    p = PIETRO_TN

    def pas(x, y, z, w, d, h, m, r):
        roundbox(x, y, z, w, d, h, m, r, 3)

    def wieza(x, y, w, d, sekcje, znak, numer):
        # Rytm dużych żeber co 8 kondygnacji. Okna poszczególnych biur
        # rysuje materiał szkła. Białe żebra zwężają się razem z koroną.
        r = min(w, d)*.352
        z = baza + 4*p
        krok = 8*p
        pas(x, y, baza-.25, w+49, d+53, 2.25, champagne, r+24)
        pas(x, y, baza+2, w+28, d+30, 9.5, glazing, r+14)
        pas(x, y, z-2.5, w+46, d+42, 2, porcelain, r+21)
        pas(x, y, z-.5, w+38, d+37, .5, soft, r+18)
        liczba = min(sekcje-2, max(4, round(sekcje*.43)))

        def profil(j, offset=0):
            t = max(0, 1+(j-sekcje)/liczba)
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

        dol,xx,wx,rr = profil(0)
        filary = [(x-znak*(w/2+2), y, z)]
        for j in range(sekcje):
            b = z + j*krok
            taras = j%4==0 and j < sekcje-liczba
            poszerz = 7 if taras else 1.5
            pas(xx,y,b,wx+2*poszerz,d+2*poszerz,3.2 if taras else 1.25,
                porcelain if taras or j%3==0 else brass,rr+poszerz)
            if taras:
                pas(xx,y,b+3.2,wx+12,d+12,.8,foliage,rr+6)
            gora,xx,wx,rr = profil(j+1)
            if j+1>=sekcje-liczba:
                filary.append((xx-znak*(wx/2+2), y, b+krok))
            emit(dol+gora, [(k,(k+1)%16,(k+1)%16+16,k+16) for k in range(16)],glazing)
            dol=gora
        z+=sekcje*krok
        # Odsłonięty pion wind i tarasy przesiadkowe na krawędzi szkła.
        os = x+znak*w/2
        block(os, y, baza, w*.19, d*.41, z-baza+4, porcelain, 6, 3)
        block(os+znak*w*.088, y, baza+5, 6, d*.245, z-baza-6, graphite, 2)
        for j in range(0,sekcje,2):
            block(os+znak*(w*.088+3), y, baza+19+krok*j, 1.6, 3, 34, strip if j%6 else brass)
        for s in (-1, 1):
            # Końce żeber trafiają w styk płaskiej części i narożnika.
            punkty = [(os-znak*r, y+s*(d/2+.5), baza+8)]
            for j in range(sekcje-liczba,sekcje+1):
                punkty.append((os-znak*profil(j)[3], y+s*(d/2+.5), baza+4*p+j*krok))
            line(punkty,5.5,porcelain,6)
            line([(u,v+s*3,h) for u,v,h in punkty],1.6,brass,2)
            line([(u,v+s*d*.105,h) for u,v,h in filary],4,champagne,5)
        pas(xx, y, z-.5, wx+8, d+8, 3, porcelain, rr+4)
        pas(xx, y, z+2.5, wx+3, d+3, 1.5, brass, rr+1)
        pas(xx, y, z+4, wx-5, d-6, 1.25, steel, rr-3)
        block(xx, y-d*.085, z+5.25, wx*.71, d*.45, 5.25, champagne, 5, 1)
        for j in (-1, 0, 1):
            block(xx+wx*.21*j, y-d*.085, z+10.5, wx*.13, d*.28, 1.6, graphite)
        if sekcje>=13:
            for a in (-1,1):
                h = (40+a*21) if sekcje>20 else (12+a*6)
                drum(xx+wx*.19*a, y-d*.21, z+10, 1.8, h, steel, 6, .75)
                drum(xx+wx*.19*a, y-d*.21, z+10+h, 1.3, 1.8, alert, 6)
        section('TN  /  Wieża %02d   •   %d pięter' % (numer, 4+sekcje*8),
                'wieza-%02d' % numer,'wieza')

    def lacznik(a, b, poziom):
        # Dwukondygnacyjny łącznik ze skrzynką nośną i dwoma pasami ruchu.
        x0,y0 = a[:2]
        x1,y1 = b[:2]
        dl = sqrt((x1-x0)**2 + (y1-y0)**2)
        ux,uy = (x1-x0)/dl,(y1-y0)/dl
        def pkt(t, v, h):
            return (x0 + ux*t - uy*v, y0 + uy*t + ux*v, baza+p*poziom+h)
        for h, w, d, m in ((-3.5,18,6,graphite),(-.25,21,.5,brass),(p,17,2*p,glazing),
                           (2*p+.75,21,1.5,porcelain)):
            beam(pkt(0,0,h),pkt(dl,0,h),w,m,d)
        n = max(4, round(dl/32))
        for s in (-1,1):
            beam(pkt(0,s*9,2*p),pkt(dl,s*9,2*p),.55,soft,.55)
            for j in range(n):
                e,f = (-5,7) if j%2 else (7,-5)
                beam(pkt(j*dl/n, s*9, e),pkt((j+1)*dl/n, s*9, f),.72,champagne)

    def park(x, y, z, w, d, n, seed):
        # Wszystkie pnie i korony mieszczą się w wysokości drzewa.
        pas(x, y, z-.25, w, d, 1.1, champagne, d*.42)
        pas(x, y, z+.85, w-4, d-4, .45, lawn, d*.39)
        for i in range(n):
            q = (i*37 + seed*17) % 71
            u = x+(i-(n-1)*.5)*(w-d)/(n-1)
            v = y+(-1 if i%2 else 1)*d*(.09+q*.001)
            h = skala_tn['drzewoMin']+(skala_tn['drzewoMax']-skala_tn['drzewoMin'])*q/70
            z0 = z+1.3
            # Jedna lekka siatka korony z trzema pierścieniami na drzewo.
            drum(u, v, z0, .38, h*.46, graphite, 4, .22)
            poly = [(cos(j*pi/3),sin(j*pi/3)) for j in range(6)]
            hull(poly,[(z0+h*.31,h*.13,h*.16,u,v), (z0+h*.62,h*.29,h*.31,u,v),
                       (z0+h,h*.085,h*.10,u,v)],foliage if q%3 else lawn)

    def podium(x, w):
        # Cokół mieści maszynownię i kilka poziomów biur. Krawędź
        # głównego tarasu przecina obie grupy galerii na tej samej wysokości.
        y = -3790
        for z, dx, dy, d, h, m, r in (
                (-820, 0, 0, 3690, 268, graphite, 345),
                (-554,-56, 0, 3620, 72, bone, 315),
                (-482,-66, 0, 3600, 32, champagne, 315),
                (-450,-290,-64,3260,179, glazing, 281),
                (-299,-113,-48,3447,17,brass,362),
                (-282,-24,-48,3530, 67, porcelain, 409),
                (-215,-124,-48,3430, 26, brass, 353),
                (-189,-161,-48,3392, baza+189, slab, 340)):
            pas(x, y+dy, z, w+dx, d, h, m, r)
        for k in range(1,5):
            pas(x,y-64,-450+8*p*k,w-263,3290,4,titan if k%2 else champagne,288)
        n = round((w-750)/189)
        for i in range(n):
            xx = x+(i-(n-1)/2)*(w-750)/n
            block(xx, -1957, -765, 141, 62, 177, steel, 11)
            block(xx, -1920, -708, 108, 13, 66, void)
            block(xx, -1913, -659, 89, 11, 12, aqua if i%5==1 else strip)
            beam((xx,-2050,-481), (xx,-2125,-270), 37, porcelain, 48)
            block(xx,-2084,-304,103,20,3,soft)
            for a in (-1,0,1):
                block(xx+a*60,-2216,-450,4,8,149,champagne)
            # Pasek świetlny w podcięciu okapu i nad wejściami.
            block(xx,-2071,-269,(w-750)/n-16,4,2,strip if i%3==0 else brass)
            block(xx,-2118,-431,117,6,2.4,soft)
        for s in (-1,1):
            for j in range(7):
                xx = x+s*(w/2-79)
                yy = y-1170+j*367
                block(xx,yy,-453,101,49,180,porcelain,12)
                block(xx,yy+153,-341,34,217,5,strip)
        section('TN  /  Pasaż i podcienie')

    # Rezerwujemy działki w płaskim układzie ulic. Dzięki temu trawniki,
    # oranżerie i historyczne kwartały nie znikają pod większą zabudową.
    zajete = []
    def wolne(x,y,w,d):
        return all(abs(x-u) >= (w+a)/2+12 or abs(y-v) >= (d+b)/2+12
                   for u,v,a,b in zajete)

    def tarasy(wieze):
        # Niższe skrzydła wyrastają z podstaw wież, po 6 pięter w uskoku.
        for x,y,w,d,n,k in wieze:
            for margines in (176,144,104,75):
                a, b = w+margines, d+.87*margines
                if not wolne(x,y,a,b):
                    continue
                zajete.append((x,y,a,b))
                stopnie = 2 if n<12 else 3
                for j in range(stopnie):
                    z = baza + j*6*p
                    r = min(a,b)*.16
                    block(x,y,z,a,b,6*p-3,glazing,r)
                    block(x,y,z+6*p-3,a+7,b+7,2.4,porcelain,r+4)
                    block(x,y,z+6*p-.6,a,b,.6,foliage if j%2==0 else brass,r)
                    for s in (-1,1):
                        block(x+s*a*.294,y+b/2+4,z+6*p-2,a*.23,2,1.3,soft)
                    a-=.8*margines/stopnie
                    b-=.7*margines/stopnie
                break
        section('TN  /  Tarasy usługowe')

    def zabudowa(x0, szer, seed):
        # Pierzeje o różnych długościach. Zostawiamy poprzeczne ulice,
        # dwa szerokie ciągi spacerowe i dojazd do torów przy dworcu.
        import random
        rng = random.Random(7325+seed)
        for j,(y,skok) in enumerate(((-2352,163),(-2548,202),(-2804,240),
                                     (-3180,215),(-3415,216),(-3650,237),
                                     (-3900,225),(-4130,210),(-4387,252),(-4780,184))):
            szer_ulicy = 48
            dostepne = szer-(968 if j==0 else 566)
            n = round(dostepne/rng.choice((182,197,225,249)))
            krok = dostepne/n
            for i in range(n):
                x = x0+(i-(n-1)*.5)*krok
                w = krok-(szer_ulicy if i%4==0 else 22)
                d = skok-rng.randint(9,24)
                if not wolne(x,y,w,d):
                    # Wąska działka przy parku zostaje dostępna z boku.
                    w *= .54
                    d *= .74
                    if not wolne(x,y,w,d):
                        continue
                zajete.append((x,y,w,d))
                block(x,y,baza-.2,w,d,p+.2,bone if i%3 else steel,15)
                block(x,y+d/2-5,baza+p,w-35,2,.6,soft)
                a = w-rng.randint(19,31)
                b = d-rng.randint(21,29)
                z = baza+p
                wys = rng.choice((5,7,9,11))*p
                # Pasaż i zielony dach. Klatki schodowe na skrzyżowaniach
                # dają podział fasad czytelny z górnej kamery gracza.
                block(x,y,z,a,b,wys-2,glazing,12)
                block(x,y,z+wys-2,a+6,b+6,2,champagne if i%4==1 else porcelain,15)
                z += wys
                block(x,y,z,a-5,b-5,1,lawn if (i+j)%3 else titan,11)
                if i%6==2:
                    block(x,y,z+1,a*.65,b*.24,1.1,water)
                    continue
                strefa = 1 if j<3 else 2
                h = rng.choice((6,7,8,11,13,14))*p*strefa
                u = x + rng.choice((-1,1))*a*.096
                v = y - b*.105
                a *= rng.choice((.41,.57,.72))
                b *= rng.choice((.42,.66))
                block(u,v,z,a,b,h-2,glazing)
                block(u,v,z+h-2,a+5,b+5,2,porcelain)
                if h>45:
                    block(u,v,z+8*p-2,a+4,b+4,2,brass)
                    block(u-a*.37,v+b/2,z,a*.16,7,h,champagne)
                block(u,v,z+h,a*.47,b*.64,3.8,steel if i%2 else graphite)
        section('TN  /  Pierzeje mieszkaniowe %d' % (seed+1))

    def oranzeria(x, y, dl, r):
        zajete.append((x,y,dl+36,2*r+27))
        # Podłużny ogród zimowy z przeszkloną kolebką.
        z=baza+14
        pas(x,y,baza-.25,dl+27,2*r+21,14.25,glazing,12)
        pas(x,y,z-2,dl+36,2*r+27,2,porcelain,14)
        def punkt(i, od, dod=0):
            a = pi*i/10
            return (x+od, y+(r+dod)*cos(a), z+(r+dod)*sin(a))
        for i in range(10):
            emit([punkt(i,-dl/2), punkt(i+1,-dl/2), punkt(i+1,dl/2), punkt(i,dl/2)],
                 [(0,1,2,3)], glazing)
        for s in (-1,1):
            emit([punkt(k,s*dl/2) for k in range(11)],
                 [tuple(range(11)) if s==1 else tuple(range(10,-1,-1))], glazing)
            block(x,y+s*(r+12),z-.9,dl,1,.6,soft)
        n = round(dl/54)
        for j in range(n+1):
            t = dl*(j/n-.5)
            line([punkt(i,t,.8) for i in range(11)],2,brass if j%3 else champagne)
        block(x,y,z+r-1,dl+2,9,3,porcelain,1)
        block(x,y,z+r+2,dl,4,1,champagne)

    def kwartal(x,y,n,seed):
        # Kamienice i małe wieżowce z biblioteki Terra Novy. Sklepy są
        # zwrócone do wewnętrznego pasażu, wysokie bloki stoją w drugim rzędzie.
        szer = n*72+34
        zajete.append((x,y,szer,187))
        pas(x,y,baza-.25,szer,187,1.8,bone,29)
        pas(x,y,baza+1.55,szer-6,181,1.95,steel,28)
        z = baza+p
        block(x,y+3,z,szer-28,14,.17,slab,4)
        for s in (-1,1):
            block(x,y+3+s*10,z,szer-31,.74,.38,soft)
        for i in range(n):
            u=x+(i-(n-1)/2)*72
            typ=(i+seed)%3
            budynek_tn(u,y+44,z,typ)
            budynek_tn(u,y-46,z,3+(seed*7+2*i)%3,pi)
            block(u+23,y+45,z,13,51,.34,lawn,4)

    def aleja(x, w, seed):
        # Ciąg pieszy w kierunku niskich przystanków po bokach placu.
        for j in range(2):
            y=-3000-1620*j
            pas(x,y,baza-.35,w-390,77,1.1,titan,34)
            for s in (-1,1):
                block(x,y+26*s,baza+.75,w-488,.9,.16,brass)
            n=round(w/186)
            for i in range(n):
                xx=x+(i-(n-1)*.5)*(w-510)/n
                block(xx,y-17,baza+.78,111,1.5,.35,soft)
                if (i+j)%3==0:
                    block(xx,y+9,baza+.7,57,14,4.2,glazing,4)
                    block(xx,y+9,baza+4.9,62,18,1,porcelain,4)
        # Zieleń wzdłuż zewnętrznej krawędzi. Górna listwa na 1,25 m.
        dl=w-1010
        block(x,-2146,baza,dl,.35,1.25,champagne)
        for i in range(round(dl/255)):
            u=x+(i-(round(dl/255)-1)*.5)*255
            park(u,-2210,baza,230,51,10,seed+i)
            block(u,-2162,baza,179,1.1,.63,soft)
        for k in (-1,1):
            u=x+k*(w*.5-221)
            block(u,-3610,baza,58,2080,.45,titan,22)
            for j in range(7):
                block(u,-2740-j*308,baza+.45,4,231,.12,brass)

    # Trzy wyspy mieszczą niską zabudowę, hale, ogrody i smukłe wieże.
    # Centrum każdej pozostawia drogę pieszą równoległą do krawędzi kanału.
    wyspy=((-7020,4270),(0,2730),(7020,4270))
    for j,(x,w) in enumerate(wyspy):
        podium(x,w)
        aleja(x,w,j)
        section('TN  /  Promenada i ogrody %d' % (j+1))

    # (x, y, szerokość, głębokość, liczba sekcji ośmiopiętrowych, kierunek łuku)
    # Jedna dominanta nad placem, reszta zróżnicowana od 220 do 580 m.
    wieze=[
        (-7610,-3930,233,215,34,-1), (-7180,-3790,162,183,18,1),
        (-8170,-3650,132,147,12,-1), (-6760,-4150,119,124,11,1),
        (-6060,-3590,141,154,16,-1), (-5590,-3850,111,126,9,1),
        (-8620,-4320,116,132,10,1), (-8010,-4370,145,131,15,-1),
        (-6310,-2670,99,111,8,1), (-5680,-2630,110,120,11,-1),
        (-6940,-2570,90,111,7,-1), (-8380,-2630,132,127,10,1),
        (-650,-4160,135,174,13,-1), (-230,-3920,161,152,19,1),
        (280,-4040,116,122,10,-1), (850,-4170,118,144,14,1),
        (620,-2730,121,133,8,1), (-680,-2670,92,124,7,-1),
        (5610,-4120,112,162,11,-1), (6210,-3940,135,152,17,1),
        (6660,-4080,103,135,12,-1), (7200,-3870,143,150,15,1),
        (7590,-3950,166,183,18,-1), (8220,-4280,128,160,12,1),
        (8540,-3850,99,131,9,-1), (5720,-2660,110,121,9,1),
        (6730,-2600,119,132,10,1), (8180,-2710,122,121,8,1)]
    for i, t in enumerate(wieze):
        wieza(*t,i+1)
    for a,b,n in ((0,1,84),(0,1,28),(0,7,48),(4,5,25),(8,9,32),
                  (12,13,66),(13,14,37),(14,15,22),(18,19,29),
                  (19,20,68),(21,22,32),(21,22,93),(23,24,25)):
        lacznik(wieze[a],wieze[b],n)
    section('TN  /  Kładki między biurami')

    for i,(x,y,n) in enumerate((
        (-7640,-2520,8),(-5940,-4170,7),(-8680,-3430,4),
        (0,-2520,9),(-780,-3490,6),(760,-3480,6),
        (6150,-2490,6),(7540,-2520,8),(5620,-3470,7),(8730,-2710,5))):
        kwartal(x,y,n,i)
    section('TN  /  Kwartały Terra Novy')
    for x,y,dl,r in ((-7590,-3310,743,84),(-6430,-3350,395,61),
                     (0,-3310,712,89),(6640,-3320,682,84),(8320,-3330,510,77)):
        oranzeria(x,y,dl,r)
    for i,(x,y,w) in enumerate(((-7640,-2790,811),(-6780,-3670,310),(-6260,-3940,479),
                              (0,-2810,743),(0,-4350,1302),(7040,-3550,775),(7560,-2740,837),
                              (6220,-4410,950),(8370,-3080,457),(-8040,-4070,511))):
        zajete.append((x,y,w,84))
        park(x,y,baza,w,84,round(w/27),27+i)
    section('TN  /  Oranżerie i skwery')

    tarasy(wieze)
    for x,y,w,d,n,k in wieze:
        zajete.append((x,y,w+50,d+56))
    for j,(x,w) in enumerate(wyspy):
        zabudowa(x,w,j)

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
                block(u+s*264,-2170,-588,3.8,4.2,22,graphite)
                block(u+s*264,-2170,-566,9,7,2,strip)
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
                for k in (-1,1):
                    park(x0,v+k*85,-509,424,50,12,34+j+5*k)
                for k in (-1,1):
                    pas(x0+k*247,v,-509,58,140,21,glazing,27)
                    pas(x0+k*247,v,-488,64,146,3,porcelain,30)
                block(x0,v,-509,420,32,1.3,slab,12)
                for k in (-1,1):
                    block(x0,v+k*17,-509,396,1.5,1.5,soft)
        for j in range(3):
            u=x+(j-1)*694
            pas(u,-4980,-590,611,851,48,champagne,142)
            pas(u,-4980,-542,533,770,33,glazing,128)
            for i in range(4):
                block(u,-5210+157*i,-509,507,14,17,brass)
    section('TN  /  Niskie promenady naprzeciw pochylni')
