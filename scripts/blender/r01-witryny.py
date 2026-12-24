"""Wyposażenie pasażu Terra Novy. Ładować po r01-palmiarnia.py.
Wywołanie witryny_tn(peron) zamyka bliską kolekcję Ogrod albo Peron.
Aluminiowe podziały szkła i tafle witryn pozostają w bazowych materiałach.
"""


def witryny_tn(peron):
    # Osie pieszych w układzie modelu. Poziom sklepów y=92,8 / 97,8 / 105,2.
    # W oranżerii 75,6 / 83,06. Detale przy ziemi omijają je o min. 1,8 m.
    front = ogt_witryna

    def znak_sklepu(x, k):
        # Emblematy z wycinanego metalu i mlecznego szkła. Akcent chłodnego
        # światła na oznaczeniach usług publicznych, ciepły na gastronomii.
        def emblemat(p, m=soft):
            u = [(x+a,84.63,7.53+b) for a,b in p]
            pole = sum(v[0]*w[2]-v[2]*w[0] for v,w in zip(u,u[1:]+u[:1]))
            emit(u,[tuple(range(len(p)))[::-1 if pole>0 else 1]],m)

        block(x,83.96,6.03,8.74,.94,2.96,graphite if k%2 else navy)
        for t in (-1,1):
            emblemat([(t*1.72,-.03),(t*3.91,-.22),(t*3.91,.22)],champagne)
        if k==0:  # filiżanka
            emblemat([(-1.16,.33),(.76,.33),(.58,-.54),(-.95,-.54)])
            emblemat([(.73,.18),(1.3,.19),(1.3,-.25),(.67,-.42)],champagne)
            front(x,84.66,6.73,2.62,.17,soft)
            for u in (-.43,.16):
                front(x+u,84.66,8.06,.15,.55,soft)
        elif k==1:  # pomoc medyczna
            front(x,84.62,6.4,.74,2.26,polar)
            for s in (-1,1):
                front(x+s*.81,84.62,7.16,.88,.74,polar)
        elif k==2:  # otwarta książka
            for s in (-1,1):
                emblemat([(s*.11,-.87),(s*1.21,-.57),(s*1.21,.93),(s*.11,.57)])
        elif k==3:  # szlifowany kamień
            emblemat([(-1.4,.32),(-.66,.94),(.66,.94),(1.4,.32)],polar)
            emblemat([(-1.26,.15),(-.57,.15),(-.16,-1.03)],champagne)
            emblemat([(-.39,.15),(.39,.15),(0,-1.08)],polar)
            emblemat([(1.26,.15),(.57,.15),(.16,-1.03)],champagne)
        elif k==4:  # bistro pod liściem
            for s in (-1,1):
                emblemat([(s*.09,-.52),(s*.09,.05),(s*1.35,.93),(s*1.05,.05)])
            front(x,84.64,6.37,.19,.73,champagne)
        else:  # igła kompasu
            emblemat([(-1.36,-.86),(-.31,.43),(1.36,.86)],polar)
            emblemat([(-1.36,-.95),(.31,-.43),(1.36,.77)],champagne)

    def drzwi(x, rozwarte):
        # Pary skrzydeł na przemian zamknięte i uchylone na pasaż.
        # Zostaje prześwit pod daszkami z ogt_loggia.
        front(x,85.89,4.61,4.43,.56,glass)
        front(x,85.94,4.65,3.83,.14,soft)
        for s in (-1,1):
            a = x+s*2.03
            b = x+s*(.54 if rozwarte else .06)
            y = 87.12 if rozwarte else 85.94
            emit([(a,85.87,1.58),(a,85.87,4.54),(b,y,4.54),(b,y,1.58)],
                 [(0,1,2,3)[::-s]],glass)
            front(b,y+.04,1.58,.13,2.97,champagne)
            front(b+s*.26,y+.09-.26*(y-85.87)/abs(a-b),2.19,.14,1.44,brass)

    def wystawa(x, k):
        # Profilowane markizy osłaniają ladę, półkę i wystawione towary.
        m = (patina,navy,glass,graphite,teal,navy)[k]
        a,b = x-5.19,x+5.19
        ogt_wstega(a,b,[(85.93,4.59),(85.93,4.87),(83.47,5.63)],m)
        for d in (-1,1):
            emit([(x+d*5.19,y,z) for y,z in
                 ((83.49,4.59),(85.93,4.59),(85.93,4.87),(83.49,5.63))],
                 [(0,1,2,3)[::d]],m)
        front(x,86,4.59,9.94,.13,champagne)
        ogt_wstega(a+.27,b-.27,[(85.26,1.57),(85.26,2.52),(83.51,2.52)],m)
        front(x,85.33,2.24,9.72,.21,brass)
        ogt_wstega(x-4.715,x+4.715,[(84.57,3.44),(84.57,3.57),(83.5,3.57)],graphite)
        for s in (-1,1):
            emit([(x+s*4.92,y,z) for y,z in
                  ((83.51,1.57),(85.26,1.57),(85.26,2.52),(83.51,2.52))],
                 [(0,1,2,3)[::s]],m)
            front(x+s*4.74,84.66,2.49,.21,2.59,champagne)
        for j in range(5):
            # Przedmioty w dwóch rzędach, w różnym oddaleniu od szyby.
            u = x-3.68+j*1.82
            i = (j+2*k)%5
            z = 2.52 if i%2==0 else 3.57
            front(u,84.97 if i%2==0 else 84.28,z,
                  (1.32,.56,.81,1.41,.63)[i],(.44,.77,.86,.46,.56)[i],
                  (ochre,glass,navy,patina,foliage)[i])

    def oprawa(x,y,h,dol,r):
        # Klosz o sześciu bokach ze smukłym zwieńczeniem. Punkt zawieszenia
        # leży na ryglu kolebki albo pod stropem parteru.
        p = [(cos(i*pi/3),sin(i*pi/3)) for i in range(7)]
        front(x,y,dol+1.93*r,.12,h-(dol+1.93*r)+.05,titan)
        t = None
        for z,skala,m in ((0,0,None),(.69,1,patina),(2.24,.79,soft),
                          (2.86,.19,brass)):
            nowy = [(x+r*skala*a,y+r*skala*b,dol+r*z) for a,b in p]
            if z==.69:
                emit([(x,y,dol)]+nowy[:-1],[(0,1+(i+1)%6,1+i) for i in range(6)],m)
            elif t:
                emit(t+nowy,[(i,i+1,i+8,i+7) for i in range(6)],m)
            t = nowy

    for i in range(18):
        x = ogt_dl*((i+.5)/18-.5)
        s = 1 if i%2 else -1
        k = (i*5+i//4+int(peron)*3)%6
        drzwi(x+s*8.46, (i+int(peron))%3!=0)
        wystawa(x-s*7.75,k)
        znak_sklepu(x+6,k)
        # Wachlarz kolumny wyprowadzony z jej pionowej listwy.
        for t in (-1,1):
            emit([(x+t*u,88.18,z) for u,z in
                  ((.24,7.1),(.67,7.76),(2.1,9.06),(4.57,10.18),
                   (2.71,10.18),(.25,8.32))], [tuple(range(6))[::-t]],brass)
        if i%2==int(peron):
            oprawa(x+3.1,89.41,10.18,6.19,.72)
    section('TN  /  Arkady handlowe i emblematy','witryny','handel')

    # Okap pośredni stanowi oś żyrandoli. Współrzędne mierzone na
    # wieloboku szklarni, zgodnie z żebrami z ogt_kolebka().
    w,r,h,y,n = (197,28,22.4,60,10) if peron else (445,49,28.5,39,22)
    y0 = y+(r+.14)*cos(3*pi/14)
    z0 = 14.5+h*sin(3*pi/14)-.21
    for j in range(0,n,2):
        u = w*((j+.5)/n-.5)
        oprawa(u,y0,z0,z0-6.38-.81*sin(j),1.05)

    def pawilon(x, z, k):
        # Pawilony wzdłuż zadrzewionej alei. W dużej oranżerii dolny
        # segment i pierwsza gzymsowa oprawa należą do kolebki.
        # Stoiska mijają zewnętrzne korony drzew. Pokrycie i okno
        # wydawcze są wysunięte ku alei, a przejście poniżej jest wolne.
        d = 2.06 if peron else 0
        if peron:
            block(x,69.1+d,z,6,3.8,2.1,patina)
            block(x,69.1+d,z+2.1,7,4.7,.67,soft)
        front(x,71.07+d,z+.21,5.58,1.53,glass)
        for t in (-1,1):
            front(x+t*1.41,71.16+d,z+.69,1.95,.47,champagne)
        if not peron and k in (1,5,7):
            d = 2.67 if k==7 else 1.19
            block(x,71.96,z+2.67,6.27,3.54,.21,brass)
        block(x,69.8+d,z+2.77,5.94,2.43,2.48,witryna_hali)
        for i in (-1,0,1):
            front(x+i*2.7,71.17+d,z+2.77,.27,2.48,brass)
        for i in (-1,1):
            front(x+i*1.36,71.12+d,z+3.03,1.91,1.26,graphite)
            front(x+i*1.36,71.23+d,z+3.86,1.48,.21,champagne)
        m = (champagne,navy,patina,teal)[k%4]
        p = [(v+d,z+u) for v,u in
             ((68,5.25),(72.45,5.25),(72.45,5.63),(69.89,7.13),(68,5.63))]
        ogt_wstega(x-3.98,x+3.98,p,m)
        for t in (-1,1):
            emit([(x+3.98*t,*v) for v in p],
                 [tuple(range(5))[::t]],m)
        front(x,72.52+d,z+5.26,6.17,.23,soft)

    def fontanna(x,y,z):
        # Stopniowana misa z taflą wody i podświetlonym trzonem.
        drum(x,y,z,1.74,.38,champagne,8,2.21)
        drum(x,y,z+.38,1.89,.12,water,8)
        drum(x,y,z+.5,.53,1.49,patina,6,.31)
        drum(x,y,z+1.99,.41,.69,brass,8,1.57)
        drum(x,y,z+2.68,1.48,.13,water,8)
        drum(x,y,z+2.81,.16,1.17,soft,5,.37)

    if not peron:
        for i in range(9):
            pawilon(-204+i*49.2,15.93,i)
        for i in range(4):
            fontanna(-179.4+i*98.4,68.74,15.99)
    else:
        for i,x in enumerate((-89.5,-30,37,86.5)):
            pawilon(x,14.5,i)
        for s in (-1,1):
            # Przedpole windy na osi zamknięcia hali. Biegi pieszych
            # w tej części przystanku kończą się przed szybami.
            x = 135*s
            profil = []
            for j in range(11):
                profil.extend([(84.6-j*.81,12+j*.23),(84.6-j*.81,12.23+j*.23)])
            profil.append((69.48,14.53))
            ogt_wstega(x-16.5,x+16.5,profil,bone)
            for k in (-1,1):
                u = x+k*16.5
                emit([(u,y,z) for y,z in profil+[(69.48,12)]],
                     [tuple(range(len(profil)+1))[::k]],champagne)
                beam((u,85,12.35),(u,75.2,14.96),.41,brass,.58)
                block(x+6.7*k,71.65,14.53,1.38,4.4,6.6,champagne,.43)
                front(x+6.7*k,73.94,15.39,.38,5.15,soft)
                fontanna(x+22.18*k,79.7,12)
            block(x,69.18,14.53,13.07,6.41,6.07,witryna_hali,.71)
            block(x,72.01,20.6,18.15,8.29,1.02,navy,1.7)
            front(x,76.21,20.77,13.9,.45,soft)
            for k in (-1,0,1):
                front(x+3.69*k,72.48,14.53,.29,5.81,brass)
    section('TN  /  Kawiarnie w ogrodzie i oprawy wiszące','kawiarnie','ogrod')
