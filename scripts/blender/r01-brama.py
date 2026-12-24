"""Terra Nova. Dworzec w koronie bram C01 i C02.
Położenie względem zewnętrznego lica w metrach, obserwator patrzy wzdłuż +X.
Przed zamknięciem każdej części rysujemy w rzucie elewacji. U wzdłuż Y,
V przed czoło hali, Z ku górze. Numer wystawia sama hala.
"""


def brm_sekcja(nazwa,kod,rodzaj='nosne'):
    for i,(u,v,z) in enumerate(V):
        V[i] = (-v,u,z)
    section('Brama / '+nazwa,kod,rodzaj)


def brm_os(n=12):
    # Środek łuku dzieli od skrajnego narożnika prześwitu niespełna 1052 m.
    # Najmniejszy promień okładziny wynosi 1068 m, także cięciwy są poza wlotem.
    p = [(1430,-2210,1,0)]
    for i in range(n+1):
        a = i*pi/(2*n)
        p.append((1430,590,cos(a),sin(a)))
    return p+[(-u,z,-x,y) for u,z,x,y in reversed(p)]


def brm_luk(os,przekroj,m):
    """Przekrój radialny po torze o dwóch łukach ćwiartkowych."""
    n = len(przekroj)
    if sum(a*d-b*c for (a,b),(c,d) in zip(przekroj,przekroj[1:]+przekroj[:1]))<0:
        przekroj = przekroj[::-1]
    v = []
    for u,z,x,y in os:
        for r,t in przekroj:
            # Skośne policzki przy tablicach odsłaniają litery podczas nalotu.
            skos = .46+.37*max(0,min(1,(r-1120)/400))
            v.append((u+x*r,(t+26)*(1-skos*x**6)-26,z+y*r))
    f = [tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))]
    for j in range(0,len(v)-n,n):
        for i in range(n):
            a,b = j+i,j+(i+1)%n
            f.append((a,b,b+n,a+n))
    emit(v,f,m)


def brm_pas(os,r0,r1,v0,v1,m):
    brm_luk(os,((r0,v0),(r1,v0),(r1,v1),(r0,v1)),m)


def brm_portal():
    os = brm_os()
    # Jarzmo przylega do szarego pancerza. Gardziel ma dwie cofnięte oprawy.
    brm_pas(os,1075,1540,-26,326,graphite)
    brm_pas(os,1068,1101,231,283,soft)
    brm_luk(os,((1086,279),(1470,279),(1470,808),(1140,808),
                (1086,702)),titan)
    brm_pas(os,1074,1102,527,607,brass)
    brm_pas(os,1068,1086,543,591,strip)
    brm_sekcja('Wewnętrzna wręga i światła podejścia','wrega')
    # Podcięcie widoczne od strony kanału, zewnętrzny okap i pas satyny.
    brm_luk(os,((1091,592),(1481,592),(1530,764),(1514,889),
                (1458,951),(1151,951),(1091,824)),champagne)
    brm_pas(os,1082,1107,652,711,graphite)
    brm_luk(os,((1097,795),(1169,904),(1169,980),(1134,980),(1097,919)),brass)
    brm_pas(os,1102,1127,905,960,strip)
    brm_pas(os,1158,1455,922,962,graphite)
    brm_pas(os,1450,1471,911,955,soft)
    # Oddzielne płyty ceramiczne z fugą, także na prostym odcinku korony.
    def plyta(a,b):
        brm_luk([a,b],((1177,947),(1443,947),(1438,971),
                        (1410,985),(1205,985),(1182,976)),porcelain)
    for s in (-1,1):
        for i in range(7):
            a,b = -2208+i*399,-1818+i*399
            if s<0:
                a,b = b,a
            plyta((s*1430,a,s,0),(s*1430,b,s,0))
        for i in range(12):
            a = (i+.018)*pi/24
            b = (i+.982)*pi/24
            if s<0:
                a,b = b,a
            plyta((s*1430,590,s*cos(a),sin(a)),(s*1430,590,s*cos(b),sin(b)))
    for i in range(9):
        u = 1428-i*317.5
        plyta((u,590,0,1),(u-309,590,0,1))
    brm_sekcja('Kliny ceramiczne i naczółek','obramowanie')
    # Złoty kartusz na osi przęseł. Wschodnie i zachodnie czoło używają
    # tego samego godła, tablice C01 i C02 zostają na bocznych pylonach.
    pion(0,991,1900,829,31,309,brass,82)
    pion(0,1009,1900,794,31,288,graphite,74)
    pion(0,1025,1900,738,12,249,void,67)
    znak(0,1034,1900,294,enamel)
    for s in (-1,1):
        for j in range(3):
            block(s*(281+j*28),1036,1841+14*j,13,16,118-28*j,strip)
    brm_sekcja('Słońce Terra Novy','godlo','galeria')


def brm_rama(s):
    u = s*3800
    # Za oprawą pozostaje wolna przestrzeń do lica numeru. Szersze tło
    # chowa również zewnętrzne końce żebrowania na surowym modelu.
    for q in (-1,1):
        x = u+q*836
        block(x,44,-528,98,132,1366,graphite,18)
        block(x,112,-538,58,32,1373,brass,12)
        block(x,129,-451,13,9,1150,soft)
    for z in (-809,810):
        block(u,84,z,1930,215,288 if z<0 else 258,graphite,39)
        block(u,188,z+70,1745,51,102,champagne,20)
        block(u,208,z+87,1430,20,19,brass)
    block(u,185,-553,1683,52,36,brass,9)
    block(u,173,795,1688,38,38,brass,8)
    block(u,192,808,1356,7,9,soft)
    for q in (-1,1):
        block(u+q*728,201,-551,126,37,29,strip)
    # Słup z pionem serwisowym po zewnętrznej stronie tarczy.
    v = s*4822
    roundbox(v,143,-2114,354,337,3968,steel,107,3)
    roundbox(v,213,-1962,285,266,3576,porcelain,101,3)
    pion(v,339,64,178,38,2611,brass,81)
    pion(v,361,64,145,37,2545,graphite,68)
    for k in range(8):
        z = -1067+298*k
        block(v,377,z,57,14,205,vent,5)
        block(v,385,z+23,22,9,163,strip if k%4 else aqua)
    for q in (-1,1):
        block(v+q*119,297,-1100,36,60,2431,champagne)
    brm_sekcja('Oprawa numeru i pion wind', 'oprawa-'+('a' if s<0 else 'b'))


def brm_stopa(s):
    u = 3896*s
    # Wspólny cokół pod salami przylotów, odsłonięte instalacje i wejścia.
    roundbox(u,187,-2332,2060,425,1260,graphite,170,3)
    roundbox(u,213,-2220,2116,455,167,champagne,193,3)
    roundbox(u,219,-2054,2091,452,38,brass,188,3)
    # Ściany maszynowni. Sala przylotów ma jeden ciągły pas szyb nad gzymsem.
    roundbox(u,154,-1832,2032,323,910,technika,137,3)
    roundbox(u,271,-1562,1890,402,213,technika,150,3)
    roundbox(u,271,-1349,1898,410,40,sterownia,152,3)
    roundbox(u,259,-1593,1958,459,56,bone,170,3)
    roundbox(u,259,-1311,1962,461,43,porcelain,170,3)
    roundbox(u,222,-1121,1910,418,298,technika,170,3)
    roundbox(u,231,-878,1966,460,79,porcelain,187,3)
    block(u,458,-839,1500,19,13,soft)
    for j in range(-4,5):
        x = u+171*j
        block(x,395,-2038,92,42,438,titan,11)
        block(x,419,-1933,55,18,229,vent)
        block(x,430,-1834,25,11,45,soft)
        block(x,463,-1542,14,35,245,brass)
        block(x,423,-1118,19,32,280,champagne)
    for q in (-1,1):
        x = u+q*782
        line([(x,230,-2212),(x,429,-1980),(x,431,-1770),
              (x,368,-1624)],74,patina,n=8)
        block(x,409,-1943,98,141,73,steel,23)
        block(x,393,-1259,98,129,441,champagne,27)
        block(x,460,-1170,36,37,256,soft)
    # Ochraniacze stóp łuku są wyższe od podstawy bocznych skrzydeł.
    x = s*2746
    roundbox(x,332,-2345,650,724,212,titan,120,2)
    roundbox(x,345,-2144,612,705,101,brass,124,2)
    roundbox(x,334,-2066,583,671,218,champagne,117,2)
    block(x,669,-2000,365,31,47,soft)
    brm_sekcja('Kotwa i poziomy przylotów','stopa-'+('a' if s<0 else 'b'))


def brm_szklarniowa(u,v,z,w,r,h,n):
    # Kolebka w kształcie spłaszczonej elipsy ze zwornikami w rytmie peronów.
    def powloka(x,dl,gr,m):
        profil = [((r+gr)*cos(i*pi/10),(h+gr)*sin(i*pi/10)) for i in range(11)]
        a = [(x+dx,v+y,z+g) for dx in (-dl/2,dl/2) for y,g in profil]
        f = [tuple(reversed(range(11))),tuple(range(11,22))]
        for i in range(11):
            j = (i+1)%11
            f.append((i,j,11+j,11+i))
        emit(a,f,m)
    powloka(u,w,0,szklo_ogrodu)
    for i in range(n+1):
        gr = 17 if i%4==0 else 8
        powloka(u-w/2+w*i/n,gr,gr,champagne if i%4 else brass)
    for s in (-1,1):
        block(u,v+s*(r+3),z, w+15,28,21,brass)
        block(u,v+s*(r+13),z+2,w+18,18,8,soft)
        block(u,v+s*r*.69,z+h*.67,w+6,21,21,steel)
    block(u,v,z+h-9,w+8,58,18,champagne)
    block(u,v,z+h+5,w+8,18,9,soft)


def brm_zielen(u,v,z,w,n):
    roundbox(u,v,z-3,w,106,13,champagne,43,2)
    roundbox(u,v,z+10,w-16,89,6,foliage,41,2)
    for i in range(n):
        k = (i*37+7)%17
        x = u+(i/(n-1)-.5)*(w-105)
        y = v+15*sin(i*2.35)
        h = skala_tn['drzewoMin']+(skala_tn['drzewoMax']-skala_tn['drzewoMin'])*k/16
        tek_krzew(x,y,z+15,h*.44,h,lawn if i%4 else foliage,i)


def brm_skrzydlo(s):
    u = s*3880
    # Zaokrąglona oficyna nad numerem bramy. Ostatnie piętra cofają się,
    # odsłaniając promenadę i arkady cieplarni.
    roundbox(u,164,1030,2104,380,1195,graphite,153,3)
    roundbox(u,204,1011,2150,433,98,graphite,185,3)
    roundbox(u,241,1107,2068,495,390,technika,206,3)
    roundbox(u,263,1490,2111,536,57,porcelain,234,3)
    roundbox(u,262,1546,1998,501,359,technika,220,3)
    roundbox(u,279,1850,2061,544,55,champagne,247,3)
    roundbox(u,255,1901,1870,445,287,technika,197,3)
    roundbox(u,312,2164,2057,662,94,porcelain,292,3)
    roundbox(u,312,2256,1990,613,16,slab,270,3)
    for j in range(-5,6):
        x = u+138*j
        block(x,489,1110,11,17,388,brass)
        block(x,513,1539,9,18,322,brass)
        block(x,480,1910,12,16,265,champagne)
        if j%2:
            block(x,495,1154,7,10,155,soft)
    # Wielkie żaluzje: z kanału ma być widać kilka dużych elementów, nie drobną siatkę arkusza.
    for k in (-1,1):
        tek_zaluzja(u+k*318,489,1346,500,118,1,5)
        tek_zaluzja(u+k*318,489,1128,500,150,1,6)
    tek_zaluzja(u,514,1586,1060,108,1,5)
    tek_szafa(u-436,514,1752,300,88,1,5)
    tek_szafa(u+436,514,1752,300,88,1,5)
    for z,v,w in ((1303,487,1660),(1717,512,1514),(2066,478,1403)):
        block(u,v,z,w,33,22,bone)
        block(u,v+18,z+4,w-38,10,6,soft)
    for q in (-1,1):
        x = u+q*751
        # Dosunięte z obu stron panoramiczne windy w stalowych obejmach.
        roundbox(x,419,1098,171,199,1081,brass,73,3)
        roundbox(x,485,1105,144,139,1068,technika_c,62,3)
        for t in (-1,1):
            block(x+t*58,547,1118,14,24,1051,champagne)
            block(x+t*58,561,1201,6,7,856,strip)
        block(x,518,1586,145,111,75,champagne,23)
        block(x,568,1606,87,18,29,soft)
    brm_szklarniowa(u,292,2265,1540,219,176,12)
    brm_zielen(u,563,2270,1360,17)
    brm_sekcja('Ogrody przesiadkowe','ogrody-'+('a' if s<0 else 'b'),'zabudowa')


def brm_dworzec():
    roundbox(0,426,2058,6050,895,136,bone,368,4)
    roundbox(0,440,2172,5942,901,29,brass,388,4)
    roundbox(0,386,2189,5819,822,386,technika,363,4)
    roundbox(0,397,2366,5940,837,30,champagne,383,3)
    roundbox(0,462,2548,6073,937,78,porcelain,386,4)
    roundbox(0,465,2624,6008,896,31,brass,359,4)
    roundbox(0,465,2651,5938,869,22,slab,351,3)
    # Pionowe żebra i świetlne pola pod gzymsem. Środkowa część holu
    # wystaje przed główną płaszczyznę antresoli.
    for j in range(-14,15):
        u = j*171
        block(u,803,2190,18,62,374,champagne)
        block(u,830,2550,106,131,12,soft)
        if abs(j)>4:
            block(u,826,2235,12,18,263,brass)
    roundbox(0,811,2165,1420,254,222,technika,114,4)
    roundbox(0,811,2387,1428,262,150,sterownia,116,4)
    roundbox(0,830,2162,1512,323,58,porcelain,137,3)
    roundbox(0,835,2520,1507,313,49,champagne,141,3)
    roundbox(0,828,2360,1438,296,24,brass,129,3)
    for i in range(-5,6):
        block(118*i,939,2218,16,22,307,brass)
        block(118*i,952,2234,7,9,275,soft)
    for q in (-1,1):
        block(q*1452,882,2181,1331,35,16,strip)
        block(q*1707,924,2588,1549,28,13,strip)
    brm_sekcja('Dworzec i wykusz dyspozytorni','dworzec','galeria')
    roundbox(0,420,2667,3446,812,56,porcelain,327,3)
    roundbox(0,420,2720,3340,768,48,technika_c,319,3)
    roundbox(0,420,2761,3382,790,17,brass,323,3)
    brm_szklarniowa(0,421,2772,2868,351,286,24)
    brm_zielen(0,850,2672,2641,34)
    for s in (-1,1):
        roundbox(s*1549,397,2746,202,601,106,technika_c,89,3)
        roundbox(s*1549,397,2847,231,624,38,champagne,96,3)
        block(s*1549,397,2885,109,435,14,vent,22)
    brm_sekcja('Świetlik głównego peronu','kolebka','strop')


def brm_baszta(s):
    # Dominanty są zwężone tylko po zewnętrznej stronie. Wewnętrzny szyb
    # zachowuje pion i przechodzi w iglicę.
    u = s*2232
    v = 422
    roundbox(u,v,2663,863,762,125,technika,311,4)
    roundbox(u,v,2784,899,784,43,porcelain,321,4)
    p = [(cos((i+.5)*pi/10),sin((i+.5)*pi/10)) for i in range(20)]
    def profil(t):
        k = max(0,(t-.36)/.64)
        r = 306-177*k*k
        return 2820+t*649,r,r*.75,u+s*(r-306),v
    hull(p,[profil(t) for t in (0,.35,.55,.72,.87,.96,1)],technika)
    for j in range(7):
        z,r,d,x,y = profil((j+.2)/7)
        drum(x,y,z,r+13,11,brass if j%3 else champagne,14,sy=.75)
    for q in (-1,1):
        punkty = []
        for t in (0,.35,.55,.72,.87,.96,1):
            z,r,d,x,y = profil(t)
            punkty.append((x+s*r*.86,y+q*d*.48,z))
        line(punkty,41,porcelain,57)
        line([(x+s*18,y+q*17,z) for x,y,z in punkty],12,strip)
        block(u-s*287,v+q*76,2820,58,69,652,porcelain,17)
        block(u-s*317,v+q*86,2844,14,26,609,soft)
    z,r,d,x,y = profil(1)
    drum(x,y,z-8,r+23,37,champagne,18,sy=.78)
    drum(x,y,z+26,r-9,58,sterownia,16,sy=.78)
    drum(x,y,z+80,r+2,18,brass,16,sy=.78)
    drum(x,y,z+95,r-24,12,vent,14,sy=.78)
    drum(x,y,z+104,28,109,titan,8,5)
    drum(x,y,z+210,8,11,alert,8)
    brm_sekcja('Wieża kontroli lotów','wieza-'+('a' if s<0 else 'b'),'wieza')


def zestaw_bramy_tn():
    station('Brama','Terra Nova / Dworzec magistrali')
    brm_portal()
    for s in (-1,1):
        brm_rama(s)
        brm_stopa(s)
        brm_skrzydlo(s)
    brm_dworzec()
    for s in (-1,1):
        brm_baszta(s)

    # Przy 12 km widać kontur nadbudówki, nie pojedyncze profile szyb.
    # Te same gniazda w modelu dalekim i bliskim przeżywają zmianę LOD.
    station('Brama-LOD','Terra Nova / Dworzec magistrali z daleka')
    os=brm_os(7)
    brm_pas(os,1075,1540,-26,326,graphite)
    brm_pas(os,1068,1101,246,283,soft)
    brm_sekcja('Wewnętrzna wręga i światła podejścia','wrega')
    brm_pas(os,1086,1513,303,945,bone)
    brm_pas(os,1082,1134,912,966,strip)
    brm_pas(os,1450,1471,912,956,soft)
    brm_sekcja('Kliny ceramiczne i naczółek','obramowanie')
    block(0,991,1745,817,76,306,graphite,27)
    block(0,1032,1846,183,17,112,strip)
    brm_sekcja('Słońce Terra Novy','godlo','galeria')
    for s in (-1,1):
        a='a' if s<0 else 'b'
        for t in (-1,1):
            block(s*3800+t*836,42,-528,98,132,1366,brass)
        for z in (-809,810):
            block(s*3800,84,z,1930,215,271,graphite)
            block(s*3800,181,z+91,1580,48,55,champagne)
        block(s*4880,108,-2114,305,345,3968,bone)
        brm_sekcja('Oprawa numeru i pion wind','oprawa-'+a)
        block(s*3896,188,-2332,2060,425,1260,graphite)
        block(s*3896,222,-1832,2032,323,983,technika)
        for z in (-1582,-877):
            block(s*3896,251,z,1966,464,79,porcelain)
        brm_sekcja('Kotwa i poziomy przylotów','stopa-'+a)
        block(s*3880,228,1030,2104,446,1195,technika,141)
        for z in (1030,1490,2164):
            block(s*3880,270,z,2104,569,83,porcelain,149)
        for t in (-1,1):
            tek_zaluzja(s*3880+t*318,452,1128,500,336,1,6,True)
        tek_zaluzja(s*3880,452,1600,1060,240,1,6,True)
        block(s*3880,313,2231,1562,373,227,szklo_ogrodu,97)
        brm_sekcja('Ogrody przesiadkowe','ogrody-'+a,'zabudowa')
    block(0,412,2058,6050,895,136,bone,271)
    block(0,386,2189,5819,822,386,technika)
    block(0,462,2548,6073,937,114,porcelain,269)
    block(0,835,2162,1512,323,393,champagne)
    brm_sekcja('Dworzec i wykusz dyspozytorni','dworzec','galeria')
    block(0,420,2667,3446,812,101,bone)
    block(0,421,2768,2868,605,275,szklo_ogrodu,174)
    brm_sekcja('Świetlik głównego peronu','kolebka','strop')
    for s in (-1,1):
        x=s*2232
        drum(x,422,2663,446,160,porcelain,8,sy=.86)
        p=[(cos((i+.5)*pi/4),sin((i+.5)*pi/4)) for i in range(8)]
        hull(p,[(2820,306,230,x,422),(3100,306,230,x,422),(3469,129,97,x-s*177,422)],technika)
        drum(x-s*177,422,3461,152,112,champagne,8,sy=.79)
        drum(x-s*177,422,3564,24,125,brass,5,7)
        brm_sekcja('Wieża kontroli lotów','wieza-'+('a' if s<0 else 'b'),'wieza')
