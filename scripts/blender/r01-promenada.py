"""Miejska krawędź nabrzeża R01. Wywoływana w r01-kanal.py przed nawinięciem łuku.
X jest odległością po łuku, +Y wskazuje kanał. Wszystkie wymiary w metrach.
"""


def promenada_tn():
    from math import pi, sin, cos, ceil

    p = PIETRO_TN
    t = TARAS_TN
    ogrod = t - 42*p
    tor = t - 19*p
    # Przy obu wylotach pochylni pociąg biegnie pod płaszczyzną lotu.
    # Odległości brzegów trzech tarasów odpowiadają podium w r01-galeria.py.
    wyspy = ((-7020, 4200), (0, 2660), (7020, 4200))

    def pasmo(rzedy, m):
        # Przekroje YZ w kolejności przeciwnej do ruchu zegara.
        # Długie listwy są dzielone wzdłuż X, żeby po zgięciu ringu nie
        # znikały w ścianie jak cięciwy łączące końce łuku.
        n = len(rzedy[0])
        b = (len(rzedy)-1)*n
        sciany = [tuple(range(n-1,-1,-1)), tuple(range(b,b+n))]
        for i in range(0,b,n):
            for j in range(n):
                k = i+(j+1)%n
                sciany.append((i+j, k, k+n, i+j+n))
        emit([v for rzad in rzedy for v in rzad], sciany, m)

    def przekroj(x, y0, y1, z, h):
        return [(x,y0,z), (x,y1,z), (x,y1,z+h), (x,y0,z+h)]

    def podzial(x, w, krok):
        n = ceil(w/krok)
        return [x+w*(j/n-.5) for j in range(n+1)]

    def listwa(x, w, y, d, z, h, m, krok=205):
        pasmo([przekroj(u, y-d/2, y+d/2, z, h) for u in podzial(x,w,krok)], m)

    def cokoly(x, w):
        # Dolne piętra zakładów, arkady z witrynami i wsporniki pod ogrodami.
        for z, h, lico, m in (
                (-630, 29, -1571, titan),
                (-601, 9.5, -1553, bone),
                (-591.5, 28*p, -1577, glazing),
                (-493.5, 19, -1562, champagne),
                (-474.5, 26*p, -1588, glazing),
                (-383.5, 12, -1560, porcelain),
                (-371.5, 13*p, -1569, glazing),
                (-326, 7.5, -1550, porcelain)):
            listwa(x, w, (-1902+lico)/2, 1902+lico, z, h, m)
        for z,v in ((-601,-1553),(-493.5,-1562),(-383.5,-1560),(-326,-1550)):
            listwa(x, w-21, v+1, 2.6, z+1, 2.4, soft)
        n = round(w/196)
        for i in range(n):
            u = x+w*((i+.5)/n-.5)
            # Pionowe szprosy z satynowanym czołem, cofnięte piętra i ciemne rygle.
            block(u,-1564,-591.5,21,66,265.5,champagne,7)
            block(u,-1530,-580,8,2.4,192,patina)
            block(u,-1527,-465,4.5,3.8,64,strip)
            for s in (-1,1):
                beam((u,-1546,-437),(u+s*38,-1546,-384),10,brass,13)
            block(u,-1543,-377,53,6,3,strip)
        # Górne piętra lokali usługowych cofnięte na drugi plan pod torowiskiem.
        listwa(x, w-44, -1803, 184, ogrod, tor-14-ogrod, glazing)
        listwa(x, w-32, -1796, 202, tor-14, 14, champagne)
        listwa(x, w-32, -1694, 3, tor-10, 3, strip)
        section('TN  /  Nabrzeże   •   arkady i podcienie')

    def drzewo(x, y, z, q):
        # Niska rozłożysta korona oraz pień. Wysokości takie jak na tarasach.
        h = skala_tn['drzewoMin'] + (skala_tn['drzewoMax']-skala_tn['drzewoMin'])*q/70
        r = h*(.26+.04*sin(x))
        emit([(x-.45,y,z),(x+.45,y,z),(x+.18,y,z+.65*h),(x-.18,y,z+.65*h)],
             [(0,3,2,1)], graphite)
        punkty = [(x,y,z+h*.26)]
        for j in range(5):
            a = (2*j+.1*q)*pi/5
            punkty.append((x+r*cos(a), y+r*sin(a), z+h*(.58+.1*sin(a))))
        punkty.append((x+h*.08,y,z+h))
        emit(punkty, [(0,1+(i+1)%5,1+i) for i in range(5)] +
             [(6,1+i,1+(i+1)%5) for i in range(5)], lawn if q%3 else foliage)

    def oranzeria(x, w, seed):
        # Kolebka z filigranowymi obręczami. Prześwity między słupami od strony
        # kanału pozwalają oglądać drzewa na tle oświetlonej ściany tylnej.
        y = -1620
        z = ogrod+9
        r = 62
        listwa(x,w,y,130,ogrod,9,glazing)
        listwa(x,w+4,y,136,z-2.6,2.6,brass)
        listwa(x,w,y+69,2,z-2.2,1.3,strip)
        listwa(x,w,y-13,3,z,43,glazing)
        listwa(x,w,y-9,3,z+1,7,soft)
        listwa(x,w,y-8,3,z+23,4,strip)
        listwa(x,w,y-9,3,z+40,3,soft)
        # Najniższe pola przeszklenia są optycznie czyste. Na sklepieniu
        # imitacja odbić z mapą szkła wspólną dla pozostałych przeszkleń R01.
        def luk(u, i, ods=0):
            a = pi*i/10
            return (u, y+(r+ods)*cos(a), z+(r+ods)*sin(a))

        xs = podzial(x, w, 54)
        for a,b in zip(xs,xs[1:]):
            emit([luk(u,i) for u in (a,b) for i in range(2,11)],
                 [(j,j+1,j+10,j+9) for j in range(8)], szklo_ogrodu)
        for s in (-1,1):
            emit([luk(x+s*w/2,i) for i in range(11)],
                 [tuple(range(11)) if s==1 else tuple(range(10,-1,-1))], szklo_ogrodu)
        # Obręcz gięta z jednego profilu, bez zaślepek na każdym załamaniu.
        for j,u in enumerate(xs):
            d = 3.2 if j in (0,len(xs)-1) else (1.9 if j%4==0 else .9)
            # Przekrój obręczy leży w płaszczyźnie X i promienia.
            # Iloczyn X × promień jest styczną do łuku.
            pasmo([[luk(u+dx,i,od) for dx,od in
                    ((-d,-1),(d,-1),(d,2.2),(-d,2.2))] for i in range(11)],
                  porcelain if j%4==0 else brass)
            block(u,y+r+2,z+.8,2.5*d,2,12,strip if j%3==0 else soft)
        for j in (1,2,4,5,7):
            _,v,h = luk(x,j,1)
            listwa(x,w,v,3 if j!=5 else 8,h-1,2.4,champagne if j%2 else brass,110)
        _,v,h = luk(x,2,2.4)
        listwa(x,w,v,1.6,h,1.6,soft,110)
        # Podświetlone rabaty widoczne od strony lotu.
        listwa(x,w-8,y+24,33,z,2,lawn)
        listwa(x,w-9,y+41,2,z,.86,strip)
        n = round(w/26)
        for j in range(n):
            u = x+(w-25)*((j+.5)/n-.5)
            q = (j*17+seed*31)%71
            drzewo(u,y+15+q*.22,z+2,q)
        for s in (-1,1):
            u=x+s*(w/2+12)
            block(u,y-1,ogrod,19,131,32,glazing,7)
            block(u,y-1,ogrod+32,23,136,6,porcelain,6)
            block(u,y+64,ogrod+17,12,4,12,soft)
        section('TN  /  Ogród zimowy   •   przęsło %02d' % seed)

    def luk_mieszkalny(x, w, pietra, kierunek):
        # Łuk zamyka się dwoma obłymi narożnikami. W środkowej części
        # mieszkania wysuwają się do kanału. Każdy uskok ma własny ogród.
        def obrys(z, h, dx, dy, m, d=0):
            szer = w-2*dx
            r = 46
            kroki = []
            for j in range(5):
                a = pi*(4-j)/8
                kroki.append((x-szer/2+r-r*sin(a), r*cos(a)-r))
            kroki.extend((u,0) for u in podzial(x,szer-2*r,108)[1:-1])
            for j in range(5):
                a = pi*j/8
                kroki.append((x+szer/2-r+r*sin(a),r*cos(a)-r))
            rzedy = []
            for u,od in kroki:
                k = 2*(u-x)/szer
                y = -1724-36*k*k+od-dy
                rzedy.append(przekroj(u, y-d if d else -1896, y, z, h))
            pasmo(rzedy,m)

        z = tor
        for j,sekcje in enumerate(pietra):
            krok = j*10
            skrzydlo = j*26
            h = p*sekcje
            # Oddzielne pasy szkła rozdzielone poziomymi płytami tarasów.
            obrys(z,h-6,skrzydlo,krok,glazing)
            obrys(z+h-6,5,skrzydlo-3,krok-11,porcelain)
            obrys(z+h-5,1.8,skrzydlo-1,krok-13,soft,2.4)
            obrys(z+h-1,1,skrzydlo+2,krok-8,brass if j%2 else lawn)
            z += h
        # Korona z gzymsem podświetlonym od dołu i mniejszymi nadbudowami.
        obrys(z,7,skrzydlo-15,krok-32,champagne)
        obrys(z+7,9,skrzydlo-11,krok-29,porcelain)
        obrys(z+16,4,skrzydlo-3,krok-23,steel)
        obrys(z+1,3,skrzydlo-14,krok-34,strip,2.6)
        for j in (-1,0,1):
            u=x+j*w*.224
            roundbox(u,-1833,z+20,w*.187,69,11+j*3,glazing,28,2)
            roundbox(u,-1833,z+31+j*3,w*.187+9,78,3,porcelain,32,2)
            block(u,-1833,z+34+j*3,w*.144,46,2,vent,10)

        # Przeszklony pion wind osłonięty parami smukłych żeber.
        for s in (-1,1):
            u=x+w*(.273*s+.048*kierunek)
            h=z-tor
            # Pod szybem przebiega kolej. Jej prześwit od stropu ma 12 m.
            roundbox(u,-1755,tor+20,83,115,h+12,graphite,30,3)
            roundbox(u,-1710,tor+20,61,57,h+7,glazing,22,3)
            for k in (-1,1):
                block(u+k*36,-1709,tor+20,9,66,h+11,champagne,4)
                block(u+k*35,-1675,tor+24,3,3,h-4,soft)
                block(u+k*19,-1682,tor+20,3,16,h+5,brass)
                kabina = tor+h*(.48+s*.125+k*.21)
                roundbox(u+k*13,-1678,kabina,13,16,11,soft,6,2)
                block(u+k*13,-1678,kabina+11,15,19,4,porcelain,6)
            roundbox(u,-1755,z+32,96,124,10,porcelain,34,3)
            block(u,-1692,z+34,48,9,3,strip)
        section('TN  /  Apartamenty   •   tarasy i windy')

    def kolej():
        # Linia wzdłuż kanału na poziomie poniżej dna kadłuba Atlasa.
        # Spoczywa na cokołach, nad placami przechodzi w estakadę.
        listwa(0, 18120, -1686, 33, tor-11,11,titan)
        listwa(0, 18120, -1669, 3, tor-8,3,champagne)
        listwa(0, 18120, -1667, 2, tor-7,1.3,soft)
        for s in (-1,1):
            listwa(0,18120,-1686+8*s,8,tor,1.5,steel)
            listwa(0,18120,-1686+8*s,3,tor+1.5,.7,brass)
        for x in (-3110,3110):
            for j in range(-4,5):
                u=x+371*j
                block(u,-1686,-630,78,111,41,graphite,21,6)
                block(u,-1686,-589,41,67,tor+578,porcelain,16)
                block(u,-1651,-560,16,7,tor+503,patina)
                block(u,-1647,-543,4,4,92,soft)
                for k in (-1,1):
                    beam((u,-1686,tor-121),(u+k*113,-1686,tor-16),27,champagne,35)
                block(u,-1686,tor-22,276,51,11,steel,4)
                block(u,-1659,tor-20,210,4,3,strip)
        # Składy o członach długości 26 m, opływowe czoła i pas okien.
        for i,x in enumerate((-8010,-6120,-3460,311,2670,5580,7740)):
            y = -1686 + (8 if i%2 else -8)
            z = tor+2.2
            for j in range(-5,6):
                u=x+j*26
                block(u,y,z,24,4,1,steel)
                block(u,y,z+1,25.5,6,2,porcelain,1)
                block(u,y,z+3,24,5.6,2.2,glazing,1)
                block(u,y+2.8,z+3.4,22,.34,1.3,strip)
                block(u,y,z+5.2,25,6,1,porcelain,1)
                if abs(j)==5:
                    s = j//5
                    beam((u+s*10,y,z+4),(u+s*16,y,z+1.5),5,porcelain,2)
                    block(u+s*16,y,z+1.8,1,4,1,polar if s==(1 if i%2 else -1) else alert)
        section('TN  /  Ekspres nad kanałem')

    for i,(x,w) in enumerate(wyspy):
        cokoly(x,w)
        n = 3 if x==0 else 5
        for j in range(n):
            krok = (w-72)/n
            oranzeria(x+(j-(n-1)/2)*krok,krok-58,10*i+j)
        if x == 0:
            luk_mieszkalny(x,w-192,(16,16,20,20,16,16),1)
        elif x < 0:
            luk_mieszkalny(x-985,2030,(16,18,16,16,18,16),-1)
            luk_mieszkalny(x+1170,1610,(14,14,16,16),1)
        else:
            luk_mieszkalny(x-1300,1360,(16,16,14,16),-1)
            luk_mieszkalny(x+790,2490,(16,20,20,20,18,18),1)
    kolej()

    # Przerwy sygnalizacji odpowiadają światłom stoczni naprzeciwko.
    for i in range(-10,10):
        for s in (-1,1):
            u = (i+.5)*946+s*347
            przy_filarze = any(abs(u-x-j*371)<101 for x in (-3110,3110) for j in range(-4,5))
            if not przy_filarze and all(abs(u-x) > w/2+68 for x,w in wyspy):
                block(u,-1618,-630,119,68,29,titan)
                block(u,-1618,-601,97,51,13,strip)
    section('TN  /  Światła podejścia do pochylni')


promenada_tn()
