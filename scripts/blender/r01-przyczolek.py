"""Bliska oprawa głowicy Y. Wpięcie po pas_dna() w widelec(True).
Dwa proste bloki oprawy turkusowej pozostają tylko w widelec(False).
Wszystkie elementy należą do sekcji konstrukcyjnej tego samego pylonu.
"""


def przyczolek_tn():
    def pas(a,b,m):
        n = len(a)
        emit(a+b, [(i,i+1,i+1+n,i+n) for i in range(n-1)],m)

    def lico(x,y,z,w,h,m):
        pas([(x-w/2,y,z),(x-w/2,y,z+h)],[(x+w/2,y,z),(x+w/2,y,z+h)],m)

    def klamra():
        # Gniazdo kasety światła nawigacyjnego. Punkt mocowania i obwiednia
        # jak w sylwecie. Ciemny fartuch zagina się nad stykami obu soczewek.
        a = None
        for y,w,dol,gora,f,m in (
                (-1364.5,31,-897,-678,9,None),
                (-1327,43.6,-902,-673.4,12,titan),
                (-1260,43.6,-902,-673.4,12,steel),
                (-1220,37,-892,-681,10,champagne),
                (-1208,29,-885,-687,7,graphite),
                (-1208,24,-881,-689,6,brass),
                (-1216,22,-880,-690,5,void)):
            p=[(x,y,z) for x,z in ((-w,dol+f),(-w,gora-f),(-w+f,gora),
               (w-f,gora),(w,gora-f),(w,dol+f),(w-f,dol),(-w+f,dol))]
            if a:
                pas(a+a[:1],p+p[:1],m)
            a=p
        emit(a,[tuple(range(8))],void)
        for s in (-1,1):
            block(s*13,-1210.25,-877,12.9,17.5,184,aqua,4.2)
            # Zagłębienia na burtach łapy rozdzielają skrajny refleks.
            emit([(s*43.8,y,z) for y,z in
                  ((-1318,-840),(-1269,-840),(-1269,-706),(-1303,-706),(-1318,-718))],
                 [(0,1,2,3,4)[::s]],graphite)
            emit([(s*44,y,z) for y,z in
                  ((-1293,-709),(-1281,-709),(-1281,-833),(-1293,-833))],
                 [(0,1,2,3)[::-s]],steel)
            emit([(s*x,y,-673) for x,y in
                  ((6,-1314),(21,-1314),(21,-1267),(6,-1267))],
                 [(0,1,2,3)[::s]],graphite)

    def arkady():
        # Wspólny ciąg komunikacji pod cofniętymi piętrami dyspozytorni.
        block(0,-1510,-690.5,945.6,234,43.5,glazing)
        block(0,-1477,-647,945.6,298,9,champagne)
        lico(0,-1327,-645.21,928,1.82,soft)
        # Każde podcienie ma osobny, łukowy glif. Jego wewnętrzna powierzchnia
        # łączy wystające lico arkad z pasem wysokich witryn.
        for j in range(-4,5):
            x = j*104.91
            a = [(x+u,-1356,z) for u,z in
                 ((-50,-690),(-50,-662),(-42,-648),(-29,-647),
                  (29,-647),(42,-648),(50,-662),(50,-690))]
            b = [(x+u,-1356,z) for u,z in
                 ((-44,-690),(-44,-666),(-37,-657),(-27,-654),
                  (27,-654),(37,-657),(44,-666),(44,-690))]
            pas(a,b,porcelain)
            pas(b,[(u,-1393,z) for u,y,z in b],titan)
            lico(x,-1392.4,-666,69,2.1,soft if j%3 else champagne)
            lico(x,-1392,-687.2,2.7,30,brass)
            lico(x+46,-1355.3,-683,2,17,brass if j%2 else soft)
        # Styk tarasu ze stropem poniżej biegnie przed arkadami.
        for s in (-1,1):
            block(s*259,-1307,-681.7,418,7.8,4.1,graphite)
            lico(s*259,-1302.6,-680.8,415,1.41,champagne)
            for i in range(10):
                u=s*(53+i*45.78)
                lico(u,-1306,-690.5,2.8,9.3,steel)
        # Świetliki w uskoku pod krawędzią podestu.
        block(0,-1444,-764,944,260,37.5,glazing)
        for s in (-1,1):
            block(s*152,-1312,-811,196,24,51,glazing,8)
            block(s*152,-1310,-764,203,49,10,titan,4)
            lico(s*152,-1284,-762,172,3.8,soft)
            for i in range(4):
                lico(s*(80+47*i),-1299,-810,4.4,46,champagne)
        for z in (-832,-809):
            lico(0,-1311,z,527,2.42,patina)

    def kabina(x,y,w,d,n,plan):
        # Superelipsa daje długi płaski bok z zaokrąglonymi narożnikami.
        def luk(t):
            return math.copysign(abs(t)**.52,t)
        p=[(w*.5*luk(cos(i*pi*2/n)),d*.5*luk(sin(i*pi*2/n))) for i in range(n)]
        a=None
        for z,k,cof,m in plan:
            b=[(x+k*u,y+k*v+cof,z) for u,v in p]
            if a:
                pas(a+a[:1],b+b[:1],m)
            a=b
        emit(a,[tuple(range(n))],vent)

    def belweder():
        # Dwa różne uskoki. Pod nimi zostaje galeria ruchu pieszego i jej
        # płaskie zadaszenie, z tyłu zachowany prześwit dla promenady.
        kabina(-152,-1526,446,177,16,(
            (-638,1,0,None),(-631,1.04,-3,graphite),(-626,1.05,-3,brass),
            (-588,1,1,glazing),(-585,1.04,3,champagne),(-581,1.04,3,porcelain),
            (-579,.886,-8,titan),(-550,.84,-8,glazing),(-547,.919,-8,soft),
            (-539,.93,-8,porcelain),(-535,.82,-7,champagne)))
        kabina(278,-1532,343,151,12,(
            (-638,.96,0,None),(-630,1.05,0,titan),(-594,.955,2,glazing),
            (-591,1.04,2,brass),(-585,1.07,2,porcelain),(-581,.88,2,steel)))
        block(91,-1538,-638,68,102,24.5,glazing,9)
        block(91,-1538,-613.5,63,108,4.3,champagne)
        for j in range(4):
            block(179+63*j,-1530,-581,42,64 if j==0 else 81,4,graphite)
        for x in (-288,-192,-112,-16):
            block(x,-1444.7,-624,3.8,19.2,31,brass)
        # Wpuszczone lamele na dachu większej dyspozytorni.
        for j in range(8):
            x = -152+(j-3.5)*35.4
            emit([(x+u,v,-534.68) for u,v in
                  ((-14,-1572),(14,-1572),(14,-1503),(-14,-1503))],
                 [(0,1,2,3)],titan if j%3 else graphite)

    def rura(punkty,n=6):
        # Pierścienie prostopadłe do dwusiecznych łuków. Nie ma szczelin
        # po zewnętrznej stronie kolana ani zaślepek na przedłużeniach.
        osie=[Vector(rzad[:3]) for rzad in punkty]
        u=Vector((.581,.813,0))
        a=None
        for i,(_,_,_,r,m) in enumerate(punkty):
            p=osie[i]
            kier=Vector((0,0,0))
            if i:
                kier+=(p-osie[i-1]).normalized()
            if i+1<len(osie):
                kier+=(osie[i+1]-p).normalized()
            t=kier.normalized()
            u=(u-t.dot(u)*t).normalized()
            v=t.cross(u)
            b=[p+u*(r*cos(j*pi*2/n))+v*(r*sin(j*pi*2/n)) for j in range(n)]
            if a:
                pas(a+a[:1],b+b[:1],m)
            a=b

    def instalacje():
        # Dwa przewody w każdej wnęce mają przesunięte względem siebie
        # kolana. Dolny łuk wraca do istniejącej poziomej magistrali.
        for s in (-1,1):
            for i in range(2):
                x,y = s*(416-62*i),-1346+18*i
                m = brass if not i else steel
                r = 23 if not i else 16
                h = -1560+54*i
                u,v = x-s*112,y+119
                rura([(x,y,-818,r,None),
                      (x,y,-1223,r,m),(x,y,-1228,r*1.24,champagne),
                      (x,y,-1250,r*1.24,titan),(x,y,-1255,r,brass),
                      (x,y,h,r,m),(x-s*12,y+16,h-49,r,m),
                      (u+s*17,v-17,h-131,r,m),(u,v,h-184,r,m),
                      (u,v,-1845,r,m),(u,v,-1862,r*1.19,titan),
                      (u,v,-1874,r,champagne),(u,v,-1926,r,m),
                      (u,v-14,-1966,r,m),(u,-1329,-2054,r,m)])
                # Krótka konsola widoczna między obejmą a ścianą.
                block(x,y-38,-1249,61,72,29,graphite)
                lico(x,y+31,-1246,21,5,soft)
        # Zasilanie wnęki obserwacyjnej pod gzymsem.
        for j in range(2):
            z=-868-j*31
            rura([(-198,-1391,z-122,11,None),(-198,-1329,z-38,11,titan),
                  (-168,-1316,z,11,brass),(168,-1316,z,11,brass if j else titan),
                  (198,-1329,z-38,11,brass),(198,-1391,z-122,11,titan)])
        for i in range(5):
            block(73*(i-2),-1324,-919,11,47,70,steel)

    def poszycie():
        for s in (-1,1):
            # Nacięcia poprzeczne na licu schodzą po obu stronach wstęgi lamp.
            for j in range(5):
                h=-1177+j*59
                x=61+(h+1329)*.595
                for a,b in ((-61,-19),(21,66)):
                    emit([(s*(x+w),-1242.7,h-.58*w+z) for w,z in
                         ((a,0),(b,0),(b,3.8),(a,3.8))],[(0,1,2,3)[::-s]],patina)
            for i in range(4):
                z=-1610-i*183
                lico(s*38,-1242.9,z,62,3.91,titan)
                lico(s*60,-1242.4,z+7,17,6.1,soft if i==1 else brass)
            for i in range(4):
                lico(s*(273+i*45),-1242.6,-844,2.7,66,steel)

    klamra()
    arkady()
    belweder()
    instalacje()
    poszycie()
