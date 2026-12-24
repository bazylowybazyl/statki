# Nabrzeże remontowe, lokalne s = długość łuku, v = odsunięcie od osi kanału.
# Łuk w osiach ringu C. Oś, pokład i dno muszą być zgodne z przekrojem w korpusRinguC.js.
station('R01-Arc','Terra Nova   /   Kanał i galeria')
R = math.hypot(43752+5300,(8*1698+620)/2)
half=9460
def kanal_tn():
    krok = half/10

    def wycisk(x, szer, s, yz, m):
        # Zamknięty profil ciągniony wzdłuż X. Lustro zachowuje normalne.
        n = len(yz)
        p = [(v*s,z) for v,z in yz]
        if sum(v*p[(j+1)%n][1]-z*p[(j+1)%n][0] for j,(v,z) in enumerate(p)) < 0:
            p.reverse()
        emit([(x+u,v,z) for u in (-szer/2,szer/2) for v,z in p],
             [tuple(range(n-1,-1,-1)),tuple(range(n,n*2))] +
             [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],m)

    def plyta(x, y, z, w, d, m):
        # Lica na dnie i w niszach są częściami poszycia, nie oddzielnymi pudłami.
        emit([(x+a*w/2,y+b*d/2,z) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))],
             [(0,1,2,3)],m)

    # Ciemne moduły dna. Wzdłuż torów biegną tylko przerwy techniczne,
    # z drobnymi lampami zagłębionymi w studzienkach zasilania.
    # Za przęsłem 10 te same nabrzeża prowadzą pod dworcem nad kanałem.
    koniec = 19 # za portalem kolejne cztery przęsła prowadzą aż pod bramę C01
    for i in range(-20,2*koniec):
        x = (i+.5)*krok/2
        block(x,0,-2705,krok/2,2370,74,void)
        for s in (-1,1):
            for j,(v,w) in enumerate(((192,362),(528,212),(892,431))):
                plyta(x,s*v,-2619,465,w,graphite if (j+i)%7 else titan)
                if (j+i)%3 == 0:
                    plyta(x-88,s*v,-2615,208,15,void)
            for v in (393,652,1117):
                plyta(x,s*v,-2625,468,9,titan)
            if i%2 == 0:
                plyta(x,s*659,-2618,178,11,soft)
                for j in range(3):
                    plyta(x+114+j*30,s*659,-2618,13,11,strip if j==0 else brass)
                for j in range(7):
                    plyta(x+j*43-136,s*393,-2621,24,30,steel)
    section('07a • Kanał   /   segmenty dna i złącza')

    def wneka(x, s):
        # Zawory i orurowanie w odsłoniętym przęśle. Pion przechodzi
        # w ukośny odcinek, po czym wraca za skrzynkę wymiennika.
        for h in (-1138,-1264):
            beam((x-424,s*1460,h),(x+424,s*1460,h),91,graphite,n=8)
            for j in (-1,1):
                beam((x+j*260,s*1460,h),(x+j*333,s*1460,h),113,steel,n=8)
        for k in (-2,-1,0,1,2):
            u = x+k*145
            kat = k%2
            v = 1440 - 57*kat
            trasa = [(u,s*1530,-1320), (u,s*v,-1388), (u,s*v,-1540),
                     (u,s*(v-137),-2065), (u,s*(v-137),-2240)]
            m = (titan,steel,ochre,graphite,steel)[k+2]
            line(trasa,76 if kat else 101,m,n=6)
            beam((u,s*v,-1455),(u,s*v,-1506),98 if kat else 122,brass if k==0 else graphite,n=6)
            beam((u,s*(v-114),-1977),(u,s*(v-130),-2036),94 if kat else 122,void,n=6)
        beam((x-433,s*1242,-2216),(x+433,s*1242,-2216),138,titan,n=8)
        for a in (-1,1):
            beam((x+a*180,s*1242,-2216),(x+a*258,s*1242,-2216),169,steel,n=8)
            block(x+a*354,s*1319,-1386,19,24,150,soft)

    def loza(x,s,i):
        # Zagłębiona ściana wymienników. Co trzecia ma pas sterowni.
        block(x,s*1485,-1423,798,59,308,technika)
        if i%3==1:
            block(x,s*1484,-1342,800,63,39,sterownia)
        else:
            for k in (-1,0,1):
                tek_zaluzja(x+k*246,s*1455.5,-1388,150,196,-s,6)
        for k in range(-4,5,2):
            u = x+k*82
            block(u-39,s*1442,-1412,9,38,290,champagne)
        for k in (-1,1):
            block(x+k*164,s*1452,-1194,120,13,4,soft)
        for j in (-1,1):
            beam((x+j*342,s*1410,-1126),(x+j*395,s*1410,-1356),60,steel,107)
        block(x,s*1415,-1412,797,203,44,titan)
        for h in (-1302,-1345):
            block(x,s*1445,h,767,12,3,champagne)
        block(x,s*1370,-1158,601,43,14,strip)
        # Półki pod oknem załamują się w stronę dna.
        wycisk(x,814,s,[(1512,-1410),(1448,-1410),(1200,-2200),
               (1200,-2300),(1346,-2300),(1515,-2090)],titan)
        for k in (-2,-1,0,1,2):
            wycisk(x+k*161,155,s,[(1451,-1452),(1417,-1452),
                   (1180,-2205),(1214,-2205)],graphite if k%2 else void)
        block(x,s*1372,-1555,366,68,72,void,18)
        block(x,s*1334,-1539,277,19,28,strip)
        block(x,s*1199,-2286,782,58,74,graphite)

    for s in (-1,1):
        for i in range(-10,koniec):
            x = (i+.5)*krok
            # Piedestał zwęża kanał dopiero głęboko poniżej ruchu.
            wycisk(x,krok,s,[(1524,-900),(1524,-2099),(1103,-2500),(1103,-2650),
                    (1200,-2650),(1620,-2110),(1620,-900)], void)
            wycisk(x,krok,s,[(1488,-2080),(1170,-2218),(1060,-2450),
                    (1060,-2586),(1136,-2645),(1570,-2080)],graphite)
            block(x,s*1125,-2516,888,155,60,titan)
            block(x,s*1042,-2509,108,14,18,soft)
            if (i+(1 if s==1 else 0))%3 == 0:
                wneka(x,s)
            else:
                loza(x,s,i)
            # Żłobienia okapu i ramka ciągłego pasa szyb od strony kanału.
            wycisk(x,krok-5,s,[(1404,-696),(1404,-926),(1451,-990),
                   (1451,-1076),(1514,-1140),(1620,-1140),(1620,-696)],bone)
            block(x,s*1444,-1040,krok-23,30,18,brass)
            block(x,s*1396,-908,krok-18,40,22,champagne)
            block(x,s*1405,-821,krok-33,37,93,void)
            for j in (-1,0,1):
                block(x+j*278,s*1380,-811,236,23,71,vent)
            block(x,s*1368,-771,231,21,12,soft)
            # Okładzina krawędzi i barierki. Przerwy sygnalizacji odpowiadają żebrom.
            block(x,s*1680,-744,krok,607,77,champagne)
            block(x,s*1665,-668,krok-8,612,38,porcelain)
            block(x,s*1504,-630,krok,87,24,titan)
            block(x,s*1504,-605,krok,5,1.4,brass)
            block(x,s*1504,-603.6,krok,3,.6,soft)
            for j in range(-3,4):
                block(x+j*134,s*1504,-606,8,8,9,graphite)
                block(x+j*134,s*1504,-597,6,6,1.5,strip)
            if s==1 and i<10:
                for j in (-1,1):
                    block(x+j*347,s*1618,-630,119,68,29,titan)
                    block(x+j*347,s*1618,-601,97,51,13,strip)
        section('07b • Kanał   /   obserwatoria i rozdzielnie')

        # Wspornik rozwidla się wzdłuż kanału. Fazowany przekrój prowadzony
        # od stopy po krawędź nabrzeża, bez łączenia gotowych prostopadłościanów.
        def zebra(x, trasa, material, d):
            v = []
            for u, y, z, b in trasa:
                f = min(b*.34, d*.31)
                okrag = [(-b+f,0),(b-f,0),(b,f),(b,d),(-b,d),(-b,f)]
                if s<0: okrag.reverse()
                v.extend((x+u+t,s*(y+k),z) for t,k in okrag)
            n = len(v)
            f = [tuple(reversed(range(6))),tuple(range(n-6,n))]
            for k in range(0,n-6,6):
                for j in range(6):
                    a,b = k+j,k+(j+1)%6
                    f.append((a,b,b+6,a+6))
            emit(v,f,material)

        for i in range(-10,koniec):
            x=(i+.5)*krok
            stopa=[(0,1051,-2480,95),(0,1003,-2300,76),(0,1218,-1560,60),
                   (0,1226,-1400,65),(0,1226,-1270,77),(0,1226,-1200,91)]
            zebra(x,stopa,porcelain,231)
            zebra(x,[(u,v-4,h,8) for u,v,h,_ in stopa],champagne,7)
            for j in (-1,1):
                droga=[(38,1227,-1273,38),(46,1227,-1202,46),(75,1233,-1140,68),
                       (136,1243,-1076,85),(334,1261,-934,88),(399,1268,-871,70),
                       (432,1278,-803,41),(432,1287,-701,41)]
                zebra(x,[(j*u,v,h,b) for u,v,h,b in droga],porcelain,212)
                zebra(x,[(j*(u-b*.58),v-4,h,5) for u,v,h,b in droga],brass,9)
                # Kierunkowa listwa umieszczona po wewnętrznej stronie rozwidlenia.
                beam((x+j*19,s*1251,-1176),(x+j*139,s*1264,-1019),12,strip)
            block(x,s*1251,-1211,84,73,59,champagne,8,6)
            block(x,s*1215,-1172,61,24,18,strip)
            block(x,s*1041,-2390,178,180,69,graphite,18,8)
            block(x,s*952,-2365,73,22,10,soft)
            if i>-10:
                u=i*krok
                block(u,s*1350,-934,166,174,309,graphite,19,17)
                block(u,s*1250,-930,106,38,280,champagne,8,8)
                block(u,s*1230,-900,77,18,243,void)
                for t in (-1,1):
                    block(u+t*16,s*1218,-877,19,13,185,aqua)
                block(u,s*1340,-693,166,196,45,porcelain,22,14)
        section('07c • Kanał   /   żebra ze światłami pozycyjnymi')

        # Węzeł pod dworcem schodzi na poziom techniczny C01.
        # Podział płyt i pochylnie kończą się równo z ostatnim przęsłem.
        for i in range(10,koniec):
            x=(i+.5)*krok
            for j in range(4):
                v=2006+775*j
                block(x,s*v,-855,krok,780,60,graphite)
                block(x,s*v,-799,krok-17,766,43,steel if j%2 else titan,50,12)
                for k in (-1,1):
                    block(x+k*224,s*v,-756,431,737,14,slab,33)
                block(x,s*(v+356),-742,758,16,6,brass if j!=2 else soft)
            if i<15:
                # Wąska linia serwisowa wzdłuż bocznej ściany.
                for j in (-1,1):
                    block(x,s*(3410+j*101),-742,krok,96,39,titan)
                    block(x,s*(3410+j*101),-703,krok,36,8,champagne)
                continue
            n=koniec-i
            h=84*n
            # Zadaszenia i komory kontroli ruchu cichną w stronę bramy.
            roundbox(x,s*2390,-755,krok-12,1120,182,graphite,133,2)
            roundbox(x,s*2380,-577,krok-18,1148,26,champagne,122,2)
            roundbox(x,s*2350,-551,krok-66,975,h-48,technika,144,2)
            roundbox(x,s*2350,-599+h,krok-60,981,42,sterownia,146,2)
            for j in range(0,n,2):
                roundbox(x,s*2350,-550+j*84,krok-50,994,9,brass,144,2)
            roundbox(x,s*2350,-551+h,krok-28,1040,24,porcelain,159,2)
            block(x,s*1832,-549+h,493,9,8,strip)
            block(x,s*2350,-527+h,640,727,14,vent,60)
            for j in range(-3,4):
                block(x+j*83,s*2350,-513+h,35,642,22,titan,10)
            for j in (-1,1):
                block(x+j*350,s*1652,-630,47,45,116,graphite,9)
                block(x+j*350,s*1652,-514,51,52,15,aqua)
            for j in range(3):
                u=x+271*(j-1)
                block(u,s*3920,-760,249,1480,123,graphite,39,14)
                block(u,s*3920,-637,211,1372,13,vent,20)
                block(u,s*3260,-627,124,44,13,soft)
        section('07d • Przyczółek i stacje kontroli ruchu')

    for i in range(-10,10):
        x=(i+.5)*krok
        block(x,-3750,-857,krok,4000,61,titan)
        block(x,2310,-853,krok,1150,80,graphite)
        # Półka po stronie stoczni. Pokład przy dokach cofa się po cięciwie,
        # dzięki czemu kliny pod wieżami przyjmują wydłużone szafki.
        d = 146 + x*x/(2*R)
        block(x,1931+d/2,-789,krok-9,d+138,129,steel,33,18)
        block(x,1915+d/2,-662,krok-13,d+117,34,graphite,42)
        for j in (-1,0,1):
            u = x+j*285
            block(u,1902+d/2,-628,272,d+72,16,titan,24)
            block(u,1879,-610,161,13,9,champagne)
            if d>500:
                block(u,1882+d*.62,-612,214,d*.59,65,void,19)
                for k in range(4):
                    block(u,1882+d*(.4+k*.141),-547,193,d*.086,24,steel)
        block(x,1807,-647,krok-5,56,22,brass)
        for j in (-1,1):
            block(x+j*347,1849,-624,62,63,35,soft)
    section('08 • Kanał   /   płyty nabrzeża')

kanal_tn()
galeria()
r01_script('promenada')
# Nisko położony dworzec przesiadkowy na skraju habitatu. Widok na
# miasto otwierają odstępy między pawilonami oraz przeszklony pasaż.
def dworzec_tn():
    p = PIETRO_TN
    t = TARAS_TN
    for i in range(-10,10):
        x=(i+.5)*946
        block(x,-5602,-826,946,260,826+t,graphite)
        block(x,-5368,-586,946,287,586+t,steel)
        block(x,-5485,t-14,946,606,14,porcelain,12)
        # Trzy poziomy peronów. Dwie belki każdej krawędzi i łukowate
        # połączenie z płytą od strony torowiska.
        for j in range(3):
            z=t+16*p*j
            block(x,-5560,z,937,288,16*p,glazing,25)
            block(x,-5470,z,946,472,6,bone,14)
            block(x,-5241,z+4,925,27,3,brass)
            block(x,-5224,z+5,877,9,1,soft)
            for k in range(5):
                block(x+183*(k-2),-5350,z,12,138,16*p,titan,4)
        gora=t+48*p
        block(x,-5460,gora,946,543,13,porcelain,18)
        block(x,-5190,gora+2,939,7,2,patina)
        block(x,-5183,gora+4,818,9,1.1,soft)
        if i%4!=0:
            # Zmienna liczba pięter i cofnięcia odsłaniają ścianę mieszkalną.
            h = (16+8*((i+10)*7%5))*p
            a = gora+13
            w = 625 + (i%3)*78
            roundbox(x,-5450,a,w,309,h,glazing,80,2)
            for k in range(1,round(h/(8*p))):
                roundbox(x,-5450,a+8*p*k,w+6,315,2,brass,82,2)
            roundbox(x,-5450,a+h,w+19,323,6,porcelain,84,2)
            block(x,-5440,a+h+6,w-190,164,9,titan,28)
            for s in (-1,1):
                block(x+s*(w/2-61),-5293,a,12,60,h,champagne,5)
                block(x+s*(w/2-61),-5261,a+3,4,4,h-7,soft)
            if i%3==1:
                drum(x,-5370,a+h+15,6,45,steel,8,2)
                drum(x,-5370,a+h+60,2,2,alert,8)
        # Dwa ciągłe tory, załamania w połowie przęsła.
        for j in (-1,1):
            v=-5020+56*j
            for k in (-1,1):
                u=x+k*236.5
                block(u,v,t+18,473,37,9,graphite)
                block(u,v,t+27,473,22,1,brass)
                block(u,v+18,t+22,472,1,1,soft)
                block(u,v,t-40,14,21,59,titan)
                if j==1:
                    block(u,-5110,t-45,17,332,11,steel)
                beam((u,v,t+16),(u,-5261,t-40),12,steel)
    # Pociągi z członów o długości wagonu. Okna i złota listwa na czole.
    for i in (-8,-1,5):
        for j in range(9):
            x=(i+.5)*946+(j-4)*26
            v=-5020+(56 if i<0 else -56)
            block(x,v,t+28,25,5.6,2,porcelain,1)
            block(x,v,t+30,24,5.3,2,glazing,.9)
            block(x,v,t+32,25,5.6,.7,porcelain,.8)
            block(x,v+2.7,t+30,23,.3,.85,soft)
            if j in (0,8):
                block(x+(-12.5 if j==0 else 12.5),v,t+29,.5,4,.65,strip)
    section('TN  /  Dworzec przy habitacie')

dworzec_tn()
# Skręcamy cały odcinek razem z łącznikami. Obrót osi Y odpowiada promieniowi habitatu.
for o in col.objects:
    for vert in o.data.vertices:
        x,y,z=vert.co
        a=x/(S*R)
        vert.co=((S*R+y)*sin(a),(S*R+y)*cos(a)-S*(R+2060),z)
    o.data.update()
