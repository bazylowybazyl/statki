"""Terra Nova / węzeł G. Oba czoła mają wspólną oś, prześwit i kody części.
Projekt w metrach, obserwator po +Y. Na wylocie ku kanałowi cała lokalna
rama obraca się o pół obrotu. Numery bram i jezdnię dokłada montaż.
"""


def ptl21_sekcja(czolo,kod,nazwa,rodzaj='nosne'):
    if czolo == 'kanal':
        # 2440 m wysunięcia przy tablicy staje się 1360 m po stronie miasta.
        for i,(x,v,z) in enumerate(V):
            V[i] = (-x,3020-v*(1360/2440),z)
    else:
        for i,(x,v,z) in enumerate(V):
            V[i] = (x,10500+v,z)
    section('TN  /  G  /  '+czolo+'  /  '+nazwa,czolo+'-'+kod,rodzaj)


def ptl21_tor(n):
    # Światło bez przeszkód do |x|=1920, z=1110. Narożnik ma promień
    # 814.4 m względem środka łuku. Najmniejsza cięciwa w LOD leży na 885 m.
    p = [(1180,-713,1,0)]
    for i in range(n+1):
        a = i*pi/(2*n)
        p.append((1180,770,cos(a),sin(a)))
    return p+[(-x,z,-u,t) for x,z,u,t in reversed(p)]


def ptl21_luk(tor,profil,m):
    """Przekrój radialny po torze. Nadwieszenie okapu rośnie ku zwornikowi."""
    n = len(profil)
    if sum(a*d-b*c for (a,b),(c,d) in zip(profil,profil[1:]+profil[:1]))<0:
        profil = profil[::-1]
    v = [(x+u*r, y*(1-.093*u**4), z+t*r)
         for x,z,u,t in tor for r,y in profil]
    f = [tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))]
    for j in range(0,len(v)-n,n):
        for i in range(n):
            a,b = j+i,j+(i+1)%n
            f.append((a,b,b+n,a+n))
    emit(v,f,m)


def ptl21_pas(tor,r1,r2,a,b,m):
    ptl21_luk(tor,[(r1,a),(r2,a),(r2,b),(r1,b)],m)


def ptl21_siodlo(czolo,lod):
    # Belka pod progiem podpiera płytę jezdni na −822. Na zewnętrznym
    # czole jej podcięcie schodzi pod burtę ringu.
    glowny = czolo == 'kosmos'
    p = [(-.92,-1),(.92,-1),(1,-.74),(1,.73),(.91,1),
         (-.91,1),(-1,.73),(-1,-.74)]
    baza = [(-1380,2450,826,0,1240)] if glowny else [(-868,2738,1168,0,1170)]
    if glowny and not lod:
        baza.append((-1004,2780,1140,0,1170))
    baza.append((-822,2798,1170,0,1170))
    hull(p,baza,titan)
    if glowny and not lod:
        # Podłużnice i wymienne kasety na spodzie. Żadna nie wystaje
        # poniżej płaszczyzny −1380 ani ponad poziom dolnego pancerza.
        for i in range(-4,5):
            x = i*514
            block(x,2167,-1185,414,170,284,graphite,52)
            block(x,2256,-1118,270,24,131,vent)
            block(x,2261,-1003,326,33,23,soft)
            beam((x+220,2016,-1346),(x+220,2328,-873),64,champagne,73)
    for s in (-1,1):
        block(s*2419,1183,-861,726,2300,357,graphite,0 if lod else 129)
        if not lod:
            block(s*2422,1186,-766,739,2322,104,champagne,114)
            block(s*2422,1181,-676,724,2308,32,brass,111)
    ptl21_sekcja(czolo,'siodlo','Ława pod progiem')


def ptl21_gardziel(czolo,lod):
    tor = ptl21_tor(5 if lod else 10)
    if lod:
        ptl21_pas(tor,913,1510,0,2212,titan)
        ptl21_pas(tor,896,935,139,337,soft)
        ptl21_pas(tor,896,967,1705,1934,strip)
        for s in (-1,1):
            block(840*s,966,1671,29,1570,24,aqua if s<0 else strip)
    else:
        ptl21_luk(tor,[(941,0),(1426,0),(1529,259),(1529,1850),
                      (1451,2026),(941,2026)],graphite)
        # Obie galerie są cofnięte za wręgami. Na skraju płytkiego portalu
        # galeria po stronie toru ma jednolitą, ciemniejszą obudowę.
        for j,y in enumerate((140,861,1582)):
            ptl21_luk(tor,[(913,y),(986,y),(989,y+186),
                           (933,y+218),(896,y+180),(896,y+62)],bone)
            ptl21_pas(tor,899,928,y+158,y+191,brass)
            if j != 1 or czolo == 'kosmos':
                ptl21_pas(tor,897,923,y+178,y+206,strip)
            if j<2:
                ptl21_pas(tor,927,958,y+199,y+722,technika_c if j else titan)
        # Pod łukiem widać kasetony sufitowe i dwa rzędy opraw w kierunku lotu.
        for i in range(-3,4):
            x = 230*i
            for y in (575,1295):
                block(x,y,1689,215,414,23,vent,22)
                block(x,y,1684,129,266,16,soft if i%2 else strip)
        for s in (-1,1):
            m = aqua if s<0 else strip
            block(s*2121,1098,-218,48,1535,795,graphite)
            for y in (493,1147,1746):
                # Groty patrzą w stronę fizycznego ruchu na tej burcie.
                for z in (-168,529):
                    beam((s*2089,y-s*112,z),(s*2089,y+s*72,164),36,m,57)
            for x in (840,1060):
                block(s*x,986,1679,31,1680,24,brass)
                block(s*x,986,1671,14,1656,14,m)
    ptl21_sekcja(czolo,'gardziel','Wręgi i galerie przelotu')


def ptl21_okap(czolo,lod):
    tor = ptl21_tor(5 if lod else 10)
    if lod:
        ptl21_pas(tor,930,1597,2091,2460,porcelain)
        ptl21_pas(tor,917,1051,2291,2469,brass)
        ptl21_pas(tor,913,992,2434,2483,strip)
    else:
        # Główny profil. Szeroka złota faseta po wewnętrznej stronie okapu
        # przechodzi w oświetloną szczelinę pod oddzielnymi płytami powłoki.
        ptl21_luk(tor,[(926,1741),(1516,1741),(1613,1995),(1601,2265),
                       (1538,2391),(1031,2391),(923,2192)],champagne)
        ptl21_pas(tor,913,947,1889,2016,brass)
        ptl21_pas(tor,903,924,1928,2004,strip)
        ptl21_luk(tor,[(929,2176),(1056,2316),(1054,2475),
                       (967,2475),(921,2317)],brass)
        ptl21_pas(tor,906,947,2261,2326,strip)
        ptl21_pas(tor,941,980,2408,2477,graphite)
        ptl21_pas(tor,932,969,2448,2491,strip)
        ptl21_pas(tor,1046,1536,2349,2432,graphite)
        ptl21_pas(tor,1501,1577,2311,2381,soft)

        def klin(a,b):
            ptl21_luk([a,b],[(1063,2417),(1498,2417),(1495,2467),
                             (1458,2492),(1119,2492),(1066,2470)],porcelain)
        for s in (-1,1):
            for i in range(5):
                a = -704+i*295
                b = a+284
                if s<0: a,b = b,a
                klin((s*1180,a,s,0),(s*1180,b,s,0))
            for i in range(10):
                a,b = (i+.018)*pi/20,(i+.982)*pi/20
                if s<0: a,b = b,a
                klin((s*1180,770,s*cos(a),sin(a)),(s*1180,770,s*cos(b),sin(b)))
        for i in range(9):
            x = 1174-i*262
            klin((x,770,0,1),(x-251,770,0,1))
    ptl21_sekcja(czolo,'okap','Zewnętrzne żebra i kliny ceramiczne')


def ptl21_bok(czolo,s,lod):
    # Tory windy i żaluzje są widoczne również podczas przelotu wzdłuż ringu.
    x = s*2467
    block(x,1062,-754,666,2080,2040,titan,0 if lod else 128)
    if lod:
        # Litera A musi stać na ciemnym tle: kamień na kamieniu znikał z daleka, a nocą zupełnie.
        block(s*2780,1051,-678,56,1742,1740,technika_c)
        for y in (330,1051,1772):
            block(s*2806,y,-556,9,196,440,vent)
        line([(s*2826,232,-634),(s*2826,1020,846),(s*2826,1808,-634)],14,strip,34)
        block(s*2804,1051,-63,35,1772,37,soft)
        block(s*2804,1051,412,35,1772,64,champagne)
        line([(s*2792,182,-634),(s*2792,1020,937),
              (s*2792,1858,-634)],62,porcelain,187)
    else:
        block(s*2748,1051,-678,116,1742,1740,technika_c,41)
        for i in range(4):
            y = 498+365*i
            block(s*2804,y,-566,12,206,410,vent,18)
            for k in range(9):
                block(s*2812,y,-548+k*43,9,190,9,steel)
            block(s*2814,y,-134,12,214,12,brass)
        for z in (-540,-63,412,863):
            block(s*2748,1051,z,144,1772,64,champagne,50)
            block(s*2818,1051,z+9,8,1457,16,soft)
        for i in range(5):
            y = 316+365*i
            block(s*2780,y,-611,76,108,1594,graphite,26)
            block(s*2812,y,-494,22,47,1351,brass)
        # Zygzak podłużnych mieczy na skraju kadłuba. Pracuje od stopy
        # ławy do osłony szybu, niezależnie od detalowania okładzin.
        for t in (0,1):
            y = 182+838*t
            line([(s*2792,y,-634),(s*2792,y+419,937),
                  (s*2792,y+838,-634)],62,porcelain,149)
            line([(s*2824,y+22,-590),(s*2824,y+419,868),
                  (s*2824,y+816,-590)],9,strip,24)
            for v,z in ((y+419,785),(y,-507)):
                block(s*2818,v,z,11,69,125,strip)
        # Fartuch z ciemnymi szczelinami serwisowymi przed ławą.
        roundbox(s*2421,2181,-716,725,553,388,steel,118,2)
        roundbox(s*2421,2207,-629,737,571,103,porcelain,119,2)
        block(s*2421,2479,-605,433,37,41,graphite)
        block(s*2421,2496,-595,387,19,21,strip)
        for i in range(-2,3):
            block(s*(2421+86*i),2448,-500,61,73,137,vent,14)
            block(s*(2421+86*i),2480,-484,28,21,21,soft)
        # Osobny pion za ekranem. Zwężenie na wysokości tablicy zostawia
        # pole od x=2070 do 2710 całkowicie płaskie.
        block(s*2771,2040,-568,101,607,1740,brass,42)
        block(s*2771,2277,-445,83,292,1438,porcelain,32)
        block(s*2771,2420,-320,52,36,1175,graphite)
        for k in range(6):
            block(s*2771,2437,-242+k*170,21,14,132,soft)
    ptl21_sekcja(czolo,'filar-'+('p' if s<0 else 'l'),'Pion wind i podpora')


def ptl21_litera(x,m):
    # Litera G ma własny obrys z otwartym prawym ramieniem.
    # Lokalna oś +X biegnie w lewo, patrząc w głąb wlotu.
    tor=[(55,51),(55,68),(47,81),(31,86),(-27,86),(-45,80),(-54,62),
         (-54,-62),(-45,-80),(-27,-86),(31,-86),(48,-80),(55,-64),
         (55,-13),(5,-13)]
    v=[]
    for i,(u,h) in enumerate(tor):
        k=Vector((u,h))
        a=k-Vector(tor[i-1]) if i else Vector((0,1))
        b=Vector(tor[i+1])-k if i+1<len(tor) else Vector((-1,0))
        n=(a.normalized()+b.normalized()).normalized()
        r=10.4/max(.65,a.normalized().dot(n))
        for t in (1,-1):
            v.append((x+239-u+t*r*n.y,2447,275+h+t*r*n.x))
    emit(v,[(i,i+1,i+3,i+2) for i in range(0,len(v)-2,2)],m)
    for dz in (-126,126):
        block(x+239,2442,275+dz-4,120,10,8,brass)


def ptl21_tablica(czolo,s,lod):
    # Od kosmosu wlot w x<0 i od kanału w x>0. Szerokość wolna 640,
    # wysokość 360. Lico Y = 12940 albo 1660, oś na z=275.
    x = 2390*s
    m = aqua if s<0 else strip
    if lod:
        block(x,2254,-398,678,372,1544,graphite)
        block(x,2445,469,619,28,36,m)
        block(x,2445,49,619,28,36,m)
    else:
        pion(x,2203,321,677,337,1554,steel,112)
        pion(x,2278,307,651,242,1416,champagne,93)
        pion(x,2388,275,678,104,424,void,25)
        for z in (36,463):
            block(x,2416,z,671,87,51,brass,22)
            block(x,2462,z+11,599,28,27,m)
        for t in (-1,1):
            block(x+t*333,2432,89,12,39,372,m)
        # Dwie głowice prowadzenia. Zbliżający się pilot widzi nad swoim
        # pasem trzy opadające groty, po drugiej stronie trzy wznoszące.
        pion(x,2371,794,598,126,519,graphite,80)
        for j in range(3):
            z = 663+j*129
            for t in (-1,1):
                beam((x+182*t,2441,z-s*48),(x,2441,z+52*s),32,m,42)
        for t in (-1,1):
            block(x+t*251,2428,640,19,46,304,brass)
            block(x+t*251,2454,676,11,17,232,soft)
        pion(x,2353,-182,596,142,348,graphite,66)
        pion(x,2398,-163,559,83,226,sterownia,48)
        for i in range(-3,4):
            block(x+i*71,2440,-271,14,18,215,champagne)
        block(x,2441,-199,541,24,16,brass)
        block(x,2443,-84,523,26,15,strip)
        for i in (-1,0,1):
            block(x+i*147,2420,-319,95,21,18,m)
    if lod:
        for t in (-1,1):
            beam((x+t*219,2452,792-s*70),(x,2452,792+s*86),56,m,64)
    ptl21_litera(x,m)
    ptl21_sekcja(czolo,'wjazd' if s<0 else 'wyjazd','Tablica kierunkowa','galeria')


def ptl21_godlo(czolo,lod):
    if lod:
        block(0,2480,1826,1190,151,519,graphite)
        cyl_y(0,2558,2086,112,47,enamel,8)
        for s in (-1,1):
            beam((94*s,2557,2086),(423*s,2557,2150),31,enamel,71)
            block(s*961,2488,1996,498,94,98,aqua if s<0 else strip)
    else:
        pion(0,2478,2080,1234,147,539,brass,121)
        pion(0,2521,2080,1192,89,501,graphite,102)
        pion(0,2551,2080,1137,39,465,void,91)
        znak(0,2569,2080,504,enamel)
        for s in (-1,1):
            for j in range(3):
                block(s*(443+j*34),2567,1973+j*25,16,19,214-j*50,strip)
            # Prowadzenie świetlne nad obu osiami ruchu.
            m = aqua if s<0 else strip
            pion(s*961,2483,2045,631,84,290,graphite,68)
            for i in range(-2,3):
                block(s*961+107*i,2524,1996,78,30,98,m)
            block(s*961,2526,2141,491,18,12,brass)
    ptl21_sekcja(czolo,'godlo','Skrzydlate słońce Terra Novy','galeria')


def ptl21_skrzydlo(s,y,przekroje,m):
    # Wytłaczanie wzdłuż X. Przekroje mają kształt ściętej krawędzi natarcia.
    a = len(V)
    p = [(-.39,0),(.39,0),(.5,.27),(.5,.73),(.39,1),
         (-.39,1),(-.5,.73),(-.5,.27)]
    hull(p,[(x,d,h,0,z) for x,z,d,h in przekroje],m)
    for i in range(a,len(V)):
        u,v,w = V[i]
        V[i] = (s*w,y+s*u,v)


def ptl21_korona(czolo,lod):
    # Skrzydlate zwieńczenie głównej hali. Czoło od strony kanału ma tylko
    # dwie listwy oraz niższy pawilon, przez co nie zasłania bramy w tle.
    glowny = czolo == 'kosmos'
    z = 2594 if glowny else 2460
    if lod:
        block(0,1087,2168,3330,1591,208,titan)
        block(0,1106,2338,2210,1550,z-2390,technika)
        block(0,1106,z-52,2218,1558,44,sterownia)
        block(0,1124,z-11,2300,1600,59,champagne)
        for s in (-1,1):
            beam((s*580,1945,z-140),(s*2190,1945,z+152),473,porcelain,186)
            if glowny:
                beam((s*580,1945,z-242),(s*1940,1945,z-56),406,champagne,107)
    else:
        roundbox(0,1105,2164,3420,1748,174,graphite,450,4)
        roundbox(0,1117,2324,3215,1778,72,porcelain,418,4)
        roundbox(0,1117,2385,3171,1740,23,brass,401,4)
        roundbox(0,1106,2387,2297,1595,z-2439,technika,263,4)
        roundbox(0,1106,z-52,2307,1605,44,sterownia,265,4)
        roundbox(0,1123,z-22,2351,1651,52,champagne,295,4)
        roundbox(0,1125,z+23,2199,1510,36,slab,242,3)
        for i in range(-5,6):
            x = i*164
            for y in (313,1906):
                block(x,y,2384,21,45,z-2372,brass)
                block(x,y+(24 if y>1000 else -24),2401,11,14,z-2441,soft)
        for s in (-1,1):
            for j in range(3 if glowny else 2):
                k = 1764+j*251
                a = 2229+j*128
                h = 2326+j*179
                p = [(536,a,424,95),(1243,a+24,477,114),
                     (k-172,h-55,369,141),(k,h+58,268,22)]
                ptl21_skrzydlo(s,1945,p,champagne if j == 1 else porcelain)
                ptl21_skrzydlo(s,1945,[(x,b+23,d+15,14) for x,b,d,t in p[:-1]],brass)
                beam((s*563,2152,a+61),(s*1215,2178,a+85),18,strip,14)
            # Dwa wykusze na końcach galerii.
            roundbox(s*1385,1098,2321,359,919,186,technika,163,3)
            roundbox(s*1385,1098,2507,367,927,42,sterownia,165,3)
            roundbox(s*1385,1098,2546,407,981,56,porcelain,180,3)
            roundbox(s*1385,1098,2591,365,863,43,brass,162,2)
            for i in range(-2,3):
                block(s*1563,1098+i*114,2367,22,25,185,champagne)
    ptl21_sekcja(czolo,'korona','Skrzydła nad halą odpraw','galeria')


def ptl21_latarnia(czolo,lod):
    glowny = czolo == 'kosmos'
    z = 2594 if glowny else 2460
    if lod:
        drum(0,1148,z+28,746,140,technika,8,602,.79)
        drum(0,1148,z+168,602,64,sterownia,8,537,.79)
        drum(0,1148,z+224,552,65,champagne,8,426,.79)
        if glowny:
            block(0,1148,z+264,146,139,297,brass)
            drum(0,1148,z+319,150,51,strip,8)
    else:
        drum(0,1148,z+41,745,131,technika,20,699,.77)
        drum(0,1148,z+161,768,38,porcelain,20,694,.77)
        drum(0,1148,z+189,566,71,sterownia,20,531,.79)
        drum(0,1148,z+249,564,25,brass,20,534,.79)
        drum(0,1148,z+270,505,22,slab,16,449,.79)
        for j in range(14):
            a = 2*pi*j/14
            c,t = cos(a),sin(a)
            beam((739*c,1148+570*t,z+52),(689*c,1148+531*t,z+166),27,champagne)
            beam((743*c,1148+573*t,z+140),(753*c,1148+582*t,z+166),22,soft)
        if glowny:
            drum(0,1148,z+278,211,79,porcelain,12,168)
            drum(0,1148,z+349,150,38,strip,12,134)
            drum(0,1148,z+381,161,53,brass,12,91)
            for i in (-1,0,1):
                h = 144 if not i else 79
                drum(62*i,1148,z+407,11,h,steel,6,6)
                drum(62*i,1148,z+401+h,11,16,alert,6,9)
    ptl21_sekcja(czolo,'latarnia','Mostek kierowania ruchem','wieza')


def zestaw_portali_tn():
    for lod in (False,True):
        station('Portal-LOD' if lod else 'Portal','G / Brama Terra Novy')
        for czolo in ('kosmos','kanal'):
            ptl21_siodlo(czolo,lod)
            ptl21_gardziel(czolo,lod)
            ptl21_okap(czolo,lod)
            for s in (-1,1):
                ptl21_bok(czolo,s,lod)
                ptl21_tablica(czolo,s,lod)
            ptl21_godlo(czolo,lod)
            ptl21_korona(czolo,lod)
            ptl21_latarnia(czolo,lod)
