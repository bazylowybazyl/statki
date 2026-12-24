"""Dworzec nad kanałem. X jest długością łuku, Y liczymy od osi drogi.

Cała zabudowa przejazdu należy do jednej kolekcji. W rzucie z góry
gra może ją odsunąć z widoku bez chowania galerii przy pochylniach.
"""
station('R01-Tunel', 'Terra Nova   /   Dworzec nad kanałem')


# Hala dworca: 24 pola między kolumnami, trzy antresole.
witryna_dworca = witryna_tn('dworzec', 100, 112, 1982)


def dworzec_nad_kanalem():
    a, b = 9700, 14200
    podstawa = -864
    p = PIETRO_TN
    poczatek, krok, liczba = a + 270, 440, 9

    def krzywa(r, szer, z, dol, n):
        # Dwie ćwiartki i płytkie poziome zwieńczenie. Krzywa od lewej
        # stopy do prawej, zgodnie z ruchem wskazówek zegara w YZ.
        l = [(-szer-r, dol)]
        for i in range(n+1):
            t = pi*i/(2*n)
            l.append((-szer-r*cos(t), z+r*sin(t)))
        return l + [(-y,h) for y,h in reversed(l)]

    def luk(x, dl, ods, grub, m, profil=(824, 752, 738, podstawa, 12)):
        # Zamknięta wstęga o stałej grubości. Wszystkie okładziny
        # i żebra są współśrodkowe, również na styku ze ścianą.
        r, szer, z, dol, n = profil
        punkty = [krzywa(r+ods+t, szer, z, dol, n) for t in (0, grub)]
        w = len(punkty[0])
        v = [(u,y,h) for u in (x-dl/2, x+dl/2) for pas in punkty for y,h in pas]
        f = []
        for j in range(w-1):
            k, t, q = j+w, j+2*w, j+3*w
            f.extend(((j,k,k+1,j+1), (t,t+1,q+1,q),
                      (j,j+1,t+1,t), (k,q,q+1,k+1)))
        f.extend(((0,2*w,3*w,w), (w-1,2*w-1,4*w-1,3*w-1)))
        emit(v,f,m)

    def portal(x, zwrot):
        # Kilka cofniętych pasów z ciemnym rowkiem między szkliwem
        # i kołnierzem. Oświetlenie widoczne też od środka tunelu.
        def obrecz(od, do, ods, grub, m):
            luk(x+zwrot*(od+do)/2, do-od, ods, grub, m)
        obrecz(69,270,0,320,titan)
        obrecz(56,85,5,280,void)
        obrecz(25,92,9,21,brass)
        obrecz(40,74,30,39,strip)
        obrecz(19,93,69,18,champagne)
        obrecz(32,90,88,35,graphite)
        obrecz(14,101,110,23,bone)
        obrecz(3,98,133,98,porcelain)
        obrecz(10,95,231,20,champagne)
        obrecz(24,83,251,8,brass)
        obrecz(44,110,262,36,porcelain)
        # Spoiny biegną prostopadle do lica ceramicznych klińców.
        contour = krzywa(824+134,752,738,podstawa,12)
        dehors = krzywa(824+230,752,738,podstawa,12)
        for (u,h),(v,g) in zip(contour[1:-1], dehors[1:-1]):
            beam((x+zwrot*3,u,h),(x+zwrot*3,v,g),6,titan)
        for s in (-1,1):
            for h in range(-600,700,269):
                block(x+zwrot*3,s*1758,h,6,95,3,titan)
            # Pełne przypory pod bocznymi galeriami.
            roundbox(x+zwrot*186, s*2098, podstawa, 300, 382, 1560, graphite, 91, 2)
            roundbox(x+zwrot*183, s*2102, -743, 309, 400, 571, technika, 91, 2)
            for h in (-748,-468,-176,635):
                roundbox(x+zwrot*180,s*2102,h,310,407,23,porcelain,95,2)
            block(x+zwrot*30,s*2098,-24,25,229,455,patina,10)
            for j in (-1,0,1):
                block(x+zwrot*15,s*(2098+j*55),45,14,12,298,soft)
            block(x+zwrot*17,s*1648,-776,15,37,106,aqua,4)
        for off in (107, 228):
            obrecz(off-16,off+16,-22,27,champagne)
            obrecz(off-10,off+10,-25,4,strip)
        obrecz(154,185,-5,9,brass)
        # Zwornik spina gzyms ze szklaną rotundą.
        block(x+zwrot*89,0,1667,160,358,251,titan,28)
        for j in range(-3,4):
            block(x+zwrot*9,j*46,1693,16,19,186,brass if j%2 else soft,4)
        section('TN  /  Portal kanału  •  '+('R01' if zwrot==1 else 'wylot'),
                'portal-wlot' if zwrot==1 else 'portal-wylot','luk',
                [-1736.,1736.], [x+zwrot*135.,270.,podstawa,752.,738.,824.,320.])

    portal(a,1)
    portal(b,-1)
    for i in range(liczba+1):
        x = poczatek+i*krok
        luk(x,42,-19,101,titan)
        luk(x,20,-28,11,champagne)
        # Cienka listwa świetlna podkreśla łuk podczas lotu pod światło.
        luk(x,8,-30,3,soft)
        section('TN  /  Wręga %02d' % i,'wrega-%02d' % i,'zebro')

    for i in range(liczba):
        x = poczatek+(i+.5)*krok
        luk(x,krok,76,216,graphite)
        # Segmenty stropu, każda oprawa zajmuje po trzy pola.
        block(x,0,1850,krok,1940,57,titan)
        block(x,0,1614,383,594,31,vent,39)
        for s in (-1,1):
            block(x,s*510,1542,392,204,101,void,20)
            block(x,s*510,1528,361,179,20,champagne,13)
            block(x,s*510,1513,338,164,18,graphite,12)
            for k in (-1,0,1):
                block(x+k*103,s*510,1506,92,130,9,strip,6)
            block(x,s*710,1574,411,36,70,brass)
            # Punkty widokowe i trzy kondygnacje techniczne w ścianach.
            block(x,s*1971,podstawa,krok,618,1440,titan)
            for z,h in ((-638,239),(-233,455),(414,272)):
                block(x,s*1633,z,381,74,h,technika,17)
                if z==-233:
                    block(x,s*1632,z+h-64,383,76,40,sterownia,17)
                block(x,s*1611,z-20,394,103,23,champagne,14)
                block(x,s*1614,z+h,394,118,36,bone,17)
                for j in (-2,2):
                    block(x+j*69,s*1592,z,7,18,h,brass)
                block(x,s*1575,z+h-9,363,28,8,soft)
            for z in (-750,306):
                block(x,s*1613,z,390,116,46,graphite)
                block(x,s*1551,z+9,357,9,19,strip if z<0 else brass)
            block(x,s*1565,-845,35,31,90,aqua)
            for k in (-1,1):
                block(x+k*174,s*1584,22,10,26,129,soft)
        # Kolejne kasety stropowe mają osobne podpory i pusty środek.
        # Położenia podajemy przed wygięciem w łuk orbity, w metrach.
        section('TN  /  Pasaż pod dworcem %02d' % i, 'przeslo-%02d' % i,'luk',
                [-1760.,1760.], [x,float(krok),podstawa,752.,738.,900.,216.])

    # Górne tarasy wyrastają z przyczółków i odciążają sylwetę dachu.
    # Skok kondygnacji zgodny z przeszkleniami całego R01.
    # Od strony stoczni to hale obsługi, od strony miasta domy.
    def pawilon(x,y,z,w,d,n,r,miasto):
        h=8*p
        roundbox(x,y,z,w+42,d+42,h,graphite,r+21,2)
        roundbox(x,y,z+h,w,d,h*n,glazing if miasto else technika,r,2)
        if not miasto:
            roundbox(x,y,z+h*n-6,w+6,d+6,36,sterownia,r+3,2)
        for j in range(0,n,2):
            g=9 if j%3==0 else 3
            roundbox(x,y,z+h*(j+1),w+2*g,d+2*g,3,champagne,r+g,2)
        gora=z+h*(n+1)
        roundbox(x,y,gora,w+52,d+52,17,porcelain,r+26,2)
        roundbox(x,y,gora+4,w+54,d+54,2,soft,r+27,2)
        roundbox(x,y,gora+17,w-47,d-47,5,slab,r-23,2)
        roundbox(x,y,gora+22,w*.66,d*.61,8,titan,r*.54,2)
        for j in (-1,1):
            block(x+j*.18*w,y,gora+30,w*.19,d*.43,3,vent)

    for s in (-1,1):
        for i in range(liczba):
            x = poczatek+(i+.5)*krok
            # Stopnie tarasów przejmują obciążenia ze sklepienia.
            for y,d,bas,haut in ((2570,604,podstawa,390),(2160,730,552,1223),
                                  (1760,520,1220,1524),(1360,620,1516,1770)):
                block(x,s*y,bas,krok,d,haut-bas,titan)
                block(x,s*(y+d*.5),haut-248,krok-17,41,198,glazing if s<0 else technika,9)
                block(x,s*y,haut-18,krok,d+84,18,porcelain,8)
                block(x,s*(y+d*.5+44),haut-21,krok-23,9,5,soft)
                block(x,s*(y+d*.5+21),bas,64,68,haut-bas-23,champagne,13)
            section('TN  /  Przyczółek %d %02d' % (s,i),
                    ('miasto-' if s<0 else 'warsztat-')+'przyczolek-%02d' % i,'przyczolek')
        for j in range(5):
            x=10372+789*j
            pawilon(x,s*2632,390,708,450,8+(j*3+s)%5,146,s<0)
            pawilon(x,s*2050,1223,727,443,5+(j+s)%4,136,s<0)
            pawilon(x,s*1580,1524,702,326,7+(2*j+s)%3,118,s<0)
            section('TN  /  Pawilony %d %02d' % (s,j),
                    ('miasto-' if s<0 else 'warsztat-')+'pawilon-%02d' % j,'zabudowa')
        for j in range(3):
            x=10540+1410*j
            pawilon(x,s*1108,1770,1230,326,5+(1+j)%4,113,True)
        for x in (10053,13847):
            pawilon(x,s*708,1907,418,455,6,171,True)
        section('TN  /  Tarasy dworca  •  '+('miasto' if s<0 else 'warsztaty'))

    # Szklana hala peronowa. Dwa ciągi sklepienia z czterema torami
    # świetlnymi, przy wlotach zaokrąglone rotundy i wieńce z brązu.
    szklarnia=(271,26,2025,1907,9)
    for i in range(liczba):
        x=poczatek+(i+.5)*krok
        luk(x,krok,0,8,glazing,szklarnia)
        for j in range(4):
            u=x-krok/2+(j+.5)*krok/4
            luk(u,6,8,6,champagne,szklarnia)
        for s in (-1,1):
            block(x,s*306,2016,krok,18,13,brass)
            block(x,s*299,1963,krok,17,4,soft)
            block(x,s*450,1906,krok,254,5,bone)
            block(x,s*432,1911,krok,97,5,foliage)
            for j in (-1,1):
                block(x,s*(700+j*82),1907,krok,115,5,graphite)
                block(x,s*(700+j*82),1912,krok,9,3,soft)
        section('TN  /  Peron %02d' % i,'peron-%02d' % i,'peron')
    for x in (10140,13760):
        for z,r,h,m in ((1894,434,32,bone),(1926,382,346,witryna_dworca),
                        (2254,404,21,champagne),(2275,427,5,soft),
                        (2280,429,22,porcelain),(2302,367,11,brass)):
            drum(x,0,z,r,h,m,32)
        for i in range(24):
            t=i*pi/12
            drum(x+382*cos(t),382*sin(t),1926,10,330,champagne,6)
        for z in (1982,2094,2206):
            drum(x,0,z,394,6,porcelain,32)
            drum(x,0,z-3,388,3,soft,32)
        section('TN  /  Rotunda %d' % x,'rotunda-%d' % x,'zabudowa')

    # Ta sama oś kanału co w r01-kanal.py. Skręcenie po podziale na
    # przęsła ogranicza strzałkę cięciwy i trzyma ściany poza skrajnią.
    for obiekt in col.objects:
        for wierzcholek in obiekt.data.vertices:
            x,y,z=wierzcholek.co
            kat=x/(S*R)
            wierzcholek.co=((S*R+y)*sin(kat),(S*R+y)*cos(kat)-S*(R+2060),z)
        obiekt.data.update()


dworzec_nad_kanalem()
