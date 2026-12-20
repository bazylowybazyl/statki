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
    for i in range(-20,20):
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
        # Zagłębione, oświetlone stanowisko obserwatorów nad wymiennikami.
        block(x,s*1485,-1423,798,59,308,glazing)
        for k in range(-4,5):
            u = x+k*82
            block(u-39,s*1442,-1412,9,38,290,champagne)
            if (i+k)%7 not in (0,1):
                block(u,s*1452,-1345,64,13,89,soft)
        for j in (-1,1):
            beam((x+j*342,s*1410,-1126),(x+j*395,s*1410,-1356),60,steel,107)
        block(x,s*1415,-1412,797,203,44,titan)
        for j in range(-3,4):
            block(x+j*113,s*1318,-1371,10,9,77,brass)
        for h in (-1302,-1345):
            block(x,s*1315,h,767,9,8,champagne)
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
        for i in range(-10,10):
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
                block(x+j*278,s*1380,-811,236,23,71,glazing)
            block(x,s*1368,-771,231,21,12,soft)
            # Okładzina krawędzi i barierki. Przerwy sygnalizacji odpowiadają żebrom.
            block(x,s*1680,-744,krok,607,77,champagne)
            block(x,s*1665,-668,krok-8,612,38,porcelain)
            block(x,s*1504,-630,krok,87,24,titan)
            block(x,s*1504,-530,krok,14,12,brass)
            block(x,s*1504,-573,krok,10,7,steel)
            for j in range(-3,4):
                block(x+j*134,s*1504,-617,12,14,96,graphite)
            for j in (-1,1):
                block(x+j*347,s*1618,-630,119,68,29,titan)
                block(x+j*347,s*1618,-601,97,51,13,strip)
        section('07b • Kanał   /   obserwatoria i rozdzielnie')

        for i in range(-9,10):
            x=i*krok
            yz=[(1296,-1092),(1329,-1422),(1329,-1488),(1074,-2220),
                (1074,-2410),(1154,-2500),(1620,-2080),(1620,-820),(1340,-820)]
            wycisk(x,104,s,yz,graphite)
            wycisk(x,68,s,[(v-16,z) for v,z in yz],bone)
            block(x,s*1342,-1150,118,170,488,titan,22,25)
            block(x,s*1253,-1067,76,28,326,void)
            block(x,s*1233,-1023,33,14,243,aqua)
            block(x,s*1233,-756,33,14,13,polar)
            block(x,s*1338,-693,166,196,45,porcelain,22,14)
            block(x,s*1027,-2364,45,84,38,brass)
            block(x,s*1360,-1788,95,226,79,steel)
        section('07c • Kanał   /   żebra ze światłami pozycyjnymi')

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
# Węzeł przesiadkowy na styku z cylindrem mieszkalnym. Linia kolei i kasetony
# ściany biegną po tym samym okręgu co taras. Bez ingerencji w zabudowę habitatu.
for i in range(-10,10):
    x=(i+.5)*946
    block(x,-5602,-826,946,260,2591,graphite)
    block(x,-5464,-559,886,69,2062,void,29)
    for j in range(4):
        z=-452+j*510
        block(x,-5410,z,877,82,302,glazing,21)
        block(x,-5324,z-39,886,263,112,titan,21)
        block(x,-5185,z-22,843,35,38,champagne,7)
        for k in range(3):
            block(x+(k-1)*263,-5161,z-19,237,17,10,soft)
            block(x+(k-1)*281,-5362,z+64,29,62,234,steel)
    block(x+416,-5317,-769,143,441,2475,steel,33)
    block(x+416,-5089,-536,76,41,1859,champagne,8)
    block(x+416,-5064,-336,28,14,1168,brass)
    block(x,-5355,1527,936,638,211,porcelain,50,45)
    block(x,-5024,1582,934,53,46,patina)
    block(x,-4989,1601,823,34,11,soft)
    # Wieńcząca linia techniczna z punktami dozorowymi.
    if i%3==1:
        roundbox(x,-5381,1757,767,596,258,glazing,184)
        roundbox(x,-5381,2008,819,645,86,porcelain,191)
        drum(x,-5370,2094,59,46,titan,8)
        drum(x,-5370,2140,19,241,steel,8)
        drum(x,-5370,2381,19,36,alert,8)
    for j in (118,1150):
        block(x,-4973,j,946,205,74,graphite)
        block(x,-4865,j+13,946,24,23,brass)
        beam((x+420,-5160,j-243),(x+420,-4905,j),54,steel)
for i in range(6):
    x=2630+i*601
    block(x,-4973,1225,593,168,143,porcelain,38,22)
    block(x,-4893,1267,541,23,71,glazing)
    for k in range(-3,4): block(x+70*k,-4872,1280,48,19,29,soft)
    block(x,-4863,1233,508,17,14,brass)
section('TN  /  Dworzec przy habitacie')
# Skręcamy cały odcinek razem z łącznikami. Obrót osi Y odpowiada promieniowi habitatu.
for o in col.objects:
    for vert in o.data.vertices:
        x,y,z=vert.co
        a=x/(S*R)
        vert.co=((S*R+y)*sin(a),(S*R+y)*cos(a)-S*(R+2060),z)
    o.data.update()
