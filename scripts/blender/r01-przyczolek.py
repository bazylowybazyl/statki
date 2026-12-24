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

    def podcien():
        # Oprawy w uskoku pod krawędzią podestu. Pomost, arkady i pawilony stawiają moduły Nabrzeze / Taras (r01-krawedz.py).
        block(0,-1444,-764,944,260,37.5,technika_c)
        for s in (-1,1):
            block(s*152,-1312,-811,196,24,51,vent,8)
            block(s*152,-1310,-764,203,49,10,titan,4)
            lico(s*152,-1284,-762,172,3.8,soft)
            for i in range(4):
                lico(s*(80+47*i),-1299,-810,4.4,46,champagne)
        for z in (-832,-809):
            lico(0,-1311,z,527,2.42,patina)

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
        # Zasilanie szaf pod gzymsem.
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
    podcien()
    instalacje()
    poszycie()
