"""Przystanek kolei miejskiej Terra Novy. Z=0 na szynie, X zgodnie z biegiem.
Pośrodku zostaje przejazd o przekroju 12,4 × 13 m. Szyny oraz sąsiednie
zadaszenia należą do linii kolejowej i zachowują jej krzywiznę.
"""


witryna_przystanku = witryna_tn('przystanek', 6.2, 8.5, -26.84)


def pt21_pas(a, b, m):
    n = len(a)
    emit(a+b, [(i,i+1,i+1+n,i+n) for i in range(n-1)], m)


def pt21_siodlo(blisko):
    if blisko:
        # Górne wcięcie obejmuje podtorze estakady. Cały element poniżej szyn.
        p = [(-14.65,-1.15),(-14.65,-2.14),(-6,-6),(6,-6),(14.65,-2.14),
             (14.65,-1.15),(7.7,-1.15),(6.7,-2.79),(-6.7,-2.79),(-7.7,-1.15)]
        n = len(p)
        for x in (-30,0,30):
            w = 3.8 if x==0 else 1.64
            emit([(x+dx,y,z) for dx in (-w,w) for y,z in p],
                 [tuple(reversed(range(n))),tuple(range(n,2*n))] +
                 [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)], champagne)
            for s in (-1,1):
                beam((x,s*7,-5.45),(x,s*14.64,-2.1),w*.74,brass,.37)
    else:
        block(0,0,-6,12,25,4.85,champagne)
    section('TN  /  Siodła estakady','siodla','nosne')


def pt21_peron(s, blisko):
    # Każda strona ma osobną krawędź prowadzącą, kasę i poczekalnię.
    y = s*10.59
    block(0,y,-1.15,90,8.44,3.25,porcelain,1.43 if blisko else 0)
    pt21_pas([(-43*s,14.92*s,.76),(-43*s,14.92*s,1.41)],
             [(43*s,14.92*s,.76),(43*s,14.92*s,1.41)],soft)
    if blisko:
        for v,m in ((6.84,strip),(7.4,brass)):
            pt21_pas([(-43,s*v,2.14),(43,s*v,2.14)],
                     [(-43,s*v+.32,2.14),(43,s*v+.32,2.14)],m)
        # Złota strzałka na przeciwległych peronach podaje kierunek jazdy.
        for u in (-37,-14,14,37):
            emit([(u+s*x,s*(9.63+b),2.16) for x,b in
                  ((-1,-1.18),(-.21,-1.18),(1,0),(-.21,1.18),(-1,1.18),(.21,0))],
                 [(0,1,2,3,4,5)],soft)
        for k in (-1,1):
            x = 27.1*k
            if k==s:
                block(x,s*11.83,2.1,9.3,4.18,4.63,witryna_przystanku,1.58)
                block(x,s*11.69,6.73,10.5,5.27,.85,porcelain,1.85)
                block(x,s*11.74,7.58,7.76,3.38,.69,brass,1.21)
                block(x,s*13.96,5.76,6.2,.23,.47,strip)
                block(x,s*9.68,3.32,5.57,.3,1.52,soft)
            else:
                block(x,s*12.7,2.1,7.91,2.21,.96,champagne,.91)
                block(x,s*12.7,3.06,7.21,1.7,.64,foliage)
            # Krótkie przerwy między poręczami są na szerokość słupów.
            for j in (0,1,2):
                u = k*(15.83+j*11.34)
                block(u,14.61*s,3.28,10.6,.33,.31,brass)
                for v in (u-4.49,u,u+4.49):
                    pt21_pas([(v-s*.11,14.61*s,2.1),(v-s*.11,14.61*s,3.28)],
                             [(v+s*.11,14.61*s,2.1),(v+s*.11,14.61*s,3.28)],champagne)
            for j in range(7):
                x = k*(13.75+j*4.29)
                b = s*(8.94+1.43*sin(j*4.57))
                h = 1.73+.16*cos(j*2.7)
                emit([(x+dx,b,2.1+h*z) for dx,z in
                      ((-.19,0),(-.28,.72),(-.11,.84),(-.11,1),(.12,1),(.12,.84),
                       (.28,.72),(.19,0))], [tuple(range(8))[::s]],void)
    section('TN  /  Poczekalnia i peron', 'peron-a' if s>0 else 'peron-b','peron')


def pt21_kolebka(a, b, r, h, z, blisko, poprzeczna=False):
    """Przeszklona kolebka o półeliptycznym przekroju, otwarta w osi X.
    Nad łącznikiem ten sam układ okuć obraca się o ćwierć obrotu.
    """
    obrot = len(V)
    n = (10 if poprzeczna else 12) if blisko else 6
    m = 2 if poprzeczna else 3

    def luk(i, e=0):
        q = pi*i/n
        return (r+e)*cos(q), z+(h+e)*sin(q)

    poczatek = 0 if poprzeczna or not blisko else 2
    punkty = [luk(i) for i in range(poczatek,n+1-poczatek)]
    pt21_pas([(a,*p) for p in punkty],[(b,*p) for p in punkty],szklo_ogrodu)
    for k in range(m+1):
        u = a+(b-a)*k/m
        s = 1 if k==m else -1
        portal = k in (0,m)
        d = (.41 if poprzeczna else .66) if portal else .23
        pol = (.7 if poprzeczna else 1) if portal else .46
        if blisko:
            pr,le = [[(u+v,*luk(i,pol)) for i in range(n+1)] for v in (d,-d)]
            pt21_pas(le,pr,porcelain if portal else brass)
            pt21_pas(pr,[(u+d,*luk(i,-.39)) for i in range(n+1)],champagne)
            pt21_pas([(u-d,*luk(i,-.39)) for i in range(n+1)],le,champagne)
            if portal:
                # Oświetlenie skierowane do wnętrza przekroju.
                pt21_pas([(u+.33,*luk(i,-.39)) for i in range(n+1)],
                         [(u-.33,*luk(i,-.39)) for i in range(n+1)],strip)
                if not poprzeczna and abs(u)>40:
                    # Lampy na czole portalu i wskaźnik osi nad środkiem toru.
                    for od,do in ((0,3),(4,5),(7,8),(9,12)):
                        pt21_pas([(s*45,*luk(i,.58)) for i in range(od,do+1)][::s],
                                 [(s*45,*luk(i,.24)) for i in range(od,do+1)][::s],strip)
                    block(s*44.29,0,19.37,1.26,4.38,2.77,graphite,.34)
                    for j in (-1,0,1):
                        y = j*1.04
                        emit([(s*45,y+s*dy,z) for dy,z in
                              ((-.23,19.87),(.23,19.87),(.23,21.59),(-.23,21.59))],
                             [(0,1,2,3)],aqua if j==0 else enamel)
        elif portal and not poprzeczna:
            i = range(n+1)
            pt21_pas([(u+s*d,*luk(t,pol)) for t in i][::s],
                     [(u+s*d,*luk(t,-.69)) for t in i][::s],champagne)
        if portal and poprzeczna:
            emit([(u,*luk(i)) for i in range(n+1)],
                 [tuple(range(n+1))[::s]],witryna_przystanku)
    if blisko and not poprzeczna:
        for i in (2,6,10):
            v,t = luk(i,.1)
            block((a+b)/2,v,t-.25,b-a,.86 if i!=6 else 1.93,.44,brass)
            if i!=6:
                v,t = luk(i,-.21)
                block((a+b)/2,v,t-.32,b-a,.43,.27,soft)
    if poprzeczna:
        for i in range(obrot,len(V)):
            x,y,z = V[i]
            V[i]=(-y,x,z)


def pt21_dach(blisko):
    if blisko:
        for a,b in ((-44.25,-10),(10,44.25)):
            pt21_kolebka(a,b,13.8,19.8,2.1,True)
    else:
        pt21_kolebka(-44.25,44.25,13.8,19.8,2.1,False)
    section('TN  /  Kolebka torowa i bramy','portale','nosne')


def pt21_zegar(s):
    # Złota tarcza w lunecie nad wejściem na obydwu końcach galerii.
    cyl_y(0,14.51*s,26.26,3.88,.59,brass,16)
    def okrag(r,y):
        return [(r*cos(j*pi/8),y*s,26.26+r*sin(j*pi/8)) for j in range(17)]
    pt21_pas(okrag(3.14,14.84)[::s],okrag(3.77,14.84)[::s],strip)
    emit(okrag(3.14,14.84)[:-1],[tuple(range(16))[::-s]],graphite)
    for a,l in ((pi*.91,1.67),(pi*.32,2.86)):
        emit([(x*cos(a)-v*sin(a),14.95*s,26.26+x*sin(a)+v*cos(a))
              for x,v in ((-.32,-.21),(l,-.11),(l,.11),(-.32,.21))],
             [(0,1,2,3)[::-s]],enamel)
    # Symbol linii T oraz dwie strzałki widoczne od strony miasta.
    block(0,s*14.79,16.07,12.4,.28,4.26,graphite)
    for z,w,h in ((19.04,3.44,.58),(16.76,.71,2.28)):
        pt21_pas([(-w*s/2,s*14.99,z),(-w*s/2,s*14.99,z+h)],
                 [(w*s/2,s*14.99,z),(w*s/2,s*14.99,z+h)],strip)
    for k in (-1,1):
        emit([(x*k,14.99*s,z+18.19) for x,z in
              ((2.67,-1.11),(3.68,-1.11),(5.07,0),(3.68,1.11),(2.67,1.11),(4.06,0))],
             [(0,1,2,3,4,5)[::-s*k]],strip)


def pt21_galeria(blisko):
    # Prostopadła galeria przesiadkowa z szybami wind tuż obok osi przejazdu.
    for s in (-1,1):
        block(0,11.02*s,2.1,15.77,7.46,11.9,witryna_przystanku,2.5 if blisko else 0)
        if blisko:
            for k in (-1,1):
                block(6.7*k,12.5*s,2.1,2.41,4.9,12.1,champagne,.61)
                block(6.7*k,14.92*s,3,1.08,.14,9.13,brass)
                block(2.92*k,14.69*s,2.1,.38,.55,12.1,brass)
            kabina = 7.2+2.7*s
            block(0,14.76*s,kabina,5.04,.42,3.26,soft)
            block(0,14.79*s,kabina+3.26,5.52,.38,.58,porcelain)
            pt21_zegar(s)
        else:
            emit([(3.7*cos(k*pi/4),14.86*s,26+3.7*sin(k*pi/4)) for k in range(8)],
                 [tuple(range(8))[::-s]],soft)
    if blisko:
        block(0,0,14,20,30,1.6,champagne,.81)
        block(0,0,15.6,18.79,29.52,5.41,witryna_przystanku,.71)
        block(0,0,21,20,30,1,porcelain,.86)
        for k in (-1,1):
            block(k*10.01,0,14.42,.19,27.34,.53,strip)
    else:
        block(0,0,14.97,20,30,7.03,witryna_przystanku)
        block(0,0,14,20,30,.97,champagne)
    pt21_kolebka(-14.37,14.37,9.23,10.3 if blisko else 11,22,blisko,True)
    section('TN  /  Kładka i zegary','galeria','galeria')


# Noga przystanku sięga od chodnika pod łożyska istniejących siodeł.
pt21_grunt = -33.36
pt21_plac_z = pt21_grunt+.21


def pt21_podpory(blisko):
    """Łuki rozchodzą się z dwóch głowic pod skrajne belki peronów."""
    dol = pt21_grunt
    gora = -1.15-dol
    for x in (-30,30):
        if not blisko:
            # W modelu dalekim pozostaje tylko siodło środkowe.
            # Filary boczne sięgają wprost do dna estakady.
            block(x,0,dol,7,9.3,-2.79-dol,champagne)
            for s in (-1,1):
                emit([(x+u,s*(5.2+.159*h),dol+h) for u,h in
                      ((-2,0),(-2,17),(-12,gora),(-8,gora),(0,24),(8,gora),(12,gora),(2,17),(2,0))],
                     [tuple(range(9))[::s]],porcelain)
            continue
        block(x,0,dol,7.36,9.2,-6-dol,titan,1.8)
        block(x,0,dol,8.19,10.28,1.46,brass,2.1)
        block(x,0,-8.16,7.96,10.53,2.16,champagne,2.4)
        for s in (-1,1):
            # Przekrój na rzucie bocznym. Cały wspornik odchyla się
            # ku elewacji, żeby trafić pod belkę za krawędzią skrajni.
            def bok(u, h, e=0):
                return x+u,s*(5.38+.16*h+e),dol+h
            lewe = [(-2.87,0),(-2.84,2),(-2,10.74),(-2,15.4),(-2.74,19.1),
                    (-4.2,22),(-7,25.9),(-12.2,30.48),(-12.2,gora),
                    (-8.15,gora),(-4.76,28.36),(-2.44,26.06)]
            kontur = lewe+[(0,24.51)]+[(-u,h) for u,h in reversed(lewe)]
            n = len(kontur)
            f = [tuple(range(n)),tuple(reversed(range(n,2*n)))] + [
                (i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
            emit([bok(u,h,e) for e in (0,-3.22) for u,h in kontur],
                 f if s>0 else [t[::-1] for t in f], porcelain)
            # Pionowe mosiężne wstawki przechodzą w dwa skrzydła.
            for k in (-1,1):
                pas = [(.8,1.22),(.64,14),(.89,18.3),(2.32,22.94),
                       (5.45,27.18),(10.4,31.72)]
                for d,w,e,m in ((0,.91,.08,brass),(.21,.26,.13,soft)):
                    pt21_pas([bok(k*(u+d),h,e) for u,h in pas][::s*k],
                             [bok(k*(u+d+w),h,e) for u,h in pas][::s*k],m)
            block(x,s*8.74,-2.62,25,4.32,1.47,champagne,.39)
            block(x,s*10.91,-2.28,22.91,.24,.46,strip)
    section('TN  /  Podpory bocznych siodeł','filary','nosne')


def pt21_wstega(x, y, z, w, h, m, s):
    pt21_pas([(x-s*w/2,s*y,z),(x-s*w/2,s*y,z+h)],
             [(x+s*w/2,s*y,z),(x+s*w/2,s*y,z+h)],m)


def pt21_hol(blisko):
    """Westybul. Przekroje wyższych kondygnacji cofają się pod torowisko."""
    dol = pt21_grunt
    n = 20 if blisko else 8
    plan = [(dol,18.3,9.46,None)]
    if blisko:
        plan += [(dol+.98,18.3,9.46,champagne),(dol+1.23,18.18,9.24,soft),
                 (-26.84,18.18,9.24,witryna_przystanku),(-26.37,19.37,9.92,brass),
                 (-25.82,19.37,9.92,strip),(-24.85,19.63,10.2,porcelain),
                 (-24.29,17.41,9.03,champagne),(-18.34,17.41,9.03,witryna_przystanku),
                 (-17.68,17.99,9.24,brass),(-17.17,17.99,9.24,porcelain),
                 (-16.86,15.69,8.57,champagne),(-11.67,15.69,8.57,witryna_przystanku),
                 (-11.26,16.28,8.69,soft),(-10.22,16.28,8.69,porcelain),
                 (-9.8,11.3,6.83,brass)]
    plan.append((-6,11.3,6.83,titan if blisko else witryna_przystanku))
    a = None
    for z,rx,ry,m in plan:
        p = [(rx*cos(i*2*pi/n),ry*sin(i*2*pi/n),z) for i in range(n)]
        if m:
            pt21_pas(a+a[:1],p+p[:1],m)
        a = p
    emit(a,[tuple(range(n))],champagne)
    if not blisko:
        for s in (-1,1):
            # Szyby pozostają po bokach także w niskiej szczegółowości.
            emit([(s*x,s*y,z) for z in (dol,-1.15) for x,y in
                  ((-6.7,7.6),(6.7,7.6),(6.7,13.9),(-6.7,13.9))],
                 [(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],witryna_przystanku)
            pt21_wstega(0,14.01,-26.91,13.32,1.8,soft,s)
        return
    for k in (-1,1):
        for j in range(-2,3):
            t = j*2*pi/n
            beam((k*18.15*cos(t),9.22*sin(t),dol+.72),
                 (k*18.15*cos(t),9.22*sin(t),-26.55),.48,brass,.58)
            beam((k*17.35*cos(t),9.12*sin(t),-24.7),
                 (k*17.35*cos(t),9.12*sin(t),-17.57),.48,porcelain,.47)


def pt21_wejscie(s):
    # Podwójne przeszklone wejście i zaokrąglony daszek nad dojściem z ulicy.
    dol = pt21_plac_z
    block(0,s*9.34,dol,7.98,1.02,6.46,graphite,.35)
    for k in (-1,1):
        pt21_wstega(k*1.72,9.91,dol,3.04,4.23,soft,s)
        pt21_wstega(k*1.72,9.96,dol,2.76,3.74,witryna_przystanku,s)
        pt21_wstega(k*.58,10,dol+.82,.15,1.82,strip,s)
    for x in (-3.54,0,3.54):
        block(x,s*10.09,dol,.35,.68,5.51,brass)
    pt21_wstega(0,9.94,dol+4.49,6.86,.8,strip,s)
    roundbox(0,s*11.87,-27.72,15.48,5.52,.68,brass,2.67,3)
    roundbox(0,s*11.69,-27.04,15.91,5.98,.83,porcelain,2.91,3)
    pt21_wstega(0,14.69,-27.02,10.12,.32,strip,s)
    block(0,s*12.01,-26.21,6.74,2.63,8.51,graphite,.46)
    # Rozeta z zegarem w złotej oprawie. Godzina jak na górnym peronie.
    cyl_y(0,s*13.42,-22.26,2.93,1.28,champagne,16)
    def tarcza(r, y):
        return [(r*cos(j*pi/8),y*s,-22.26+r*sin(j*pi/8)) for j in range(17)]
    pt21_pas(tarcza(2.36,14.12)[::s],tarcza(2.78,14.12)[::s],enamel)
    emit(tarcza(2.36,14.12)[:-1],[tuple(range(16))[::-s]],graphite)
    for j in range(12):
        t = pi*j/6
        emit([(r*cos(t+u),14.18*s,-22.26+r*sin(t+u)) for r,u in
              ((1.84,-.032),(2.22,-.032),(2.22,.032),(1.84,.032))],
             [(0,1,2,3)[::-s]],strip)
    for a,l in ((pi*.91,1.28),(pi*.32,1.94)):
        emit([(x*cos(a)-v*sin(a),14.25*s,-22.26+x*sin(a)+v*cos(a))
              for x,v in ((-.23,-.14),(l,-.09),(l,.09),(-.23,.14))],
             [(0,1,2,3)[::-s]],enamel)
    # Schodkowy zwornik nad tarczą i złote skrzydła w osi wejścia.
    for j in range(3):
        pt21_wstega(0,13.43,-19.05+.31*j,1.8+1.79*j,.19,strip,s)
    for k in (-1,1):
        block(k*3.06,13.18*s,-25.94,.39,.45,8.19,brass)


def pt21_pion(s, k):
    # Winda dochodzi do spodu płyty dokładnie pod szybem z galerii poprzecznej.
    x = k*5.57
    dol = pt21_grunt
    block(x,s*10.59,dol,4.44,6.96,-1.15-dol,witryna_przystanku,.74)
    for i in (-1,1):
        block(x+i*1.79,s*12.55,dol,.77,3.33,-1.15-dol,champagne,.22)
        pt21_wstega(x+i*1.79,14.29,-26.15,.18,23.1,soft,s)
    for z in (-17.13,-9.6,-2.72):
        block(x,s*11.42,z,4.64,5.84,.64,porcelain,.26)
    z = -23.02 if s*k==1 else -7.65
    block(x,s*13.86,z,2.83,1.04,3.47,brass,.37)
    pt21_wstega(x,14.48,z+.38,2.24,2.56,soft,s)
    pt21_wstega(x,14.52,z+.44,.11,2.44,graphite,s)
    block(x,10.86*s,dol,4.89,6.89,1.42,porcelain,.66)


def pt21_rotunda(blisko):
    pt21_hol(blisko)
    if blisko:
        for s in (-1,1):
            pt21_wejscie(s)
            for k in (-1,1):
                pt21_pion(s,k)
    section('TN  /  Westybul i windy peronów','rotunda','dworzec')


def pt21_klomb(x, s, w, k):
    y = s*12.44
    z = pt21_plac_z
    block(x,y,z,w,2.88,.75,porcelain,1.29)
    block(x,y,z+.75,w-1.48,1.97,.28,foliage)
    pt21_wstega(x,13.97,z+.24,w-2.71,.21,soft,s)
    for i in (-1,1):
        a,b = x+i*w*.236,y+.35*sin(k+i)
        h = 3.86+1.02*cos(i+k*.91)
        emit([(a+dx,b+dy,z+v) for dx,dy,v in
              ((-.17,-.17,1.03),(.17,-.17,1.03),(0,.17,1.03),(.11,0,1.03+h*.67))],
             [(0,1,3),(1,2,3),(2,0,3)],patina)
        p = [(a,b,z+1+h*.24)]
        for t in range(5):
            q = 2*pi*t/5+k
            p.append((a+h*.29*cos(q),b+h*.3*sin(q),z+1+h*(.62+.07*cos(q))))
        p.append((a+.15*i,b,z+1+h))
        emit(p, [(0,1+(j+1)%5,1+j) for j in range(5)] +
             [(6,1+j,1+(j+1)%5) for j in range(5)], lawn if i>0 else foliage)


def pt21_latarnia(x,y):
    z = pt21_plac_z
    p = [(1,0),(0,1),(-1,0),(0,-1)]
    hull(p,[(z,.23,.23,x,y),(z+3.63,.092,.092,x,y)],brass)
    hull(p,[(z+3.63,.15,.15,x,y),(z+4.49,.53,.53,x,y),(z+4.7,.3,.3,x,y)],strip)


def pt21_pasazer(x, y, i):
    # Trójwymiarowe postaci zachowują sylwetkę także z wagonu i wzdłuż alei.
    z = pt21_plac_z+.015
    h = 1.73+.16*cos(i*4.86)
    a = .71*i
    def punkt(u, v, t):
        return x+u*cos(a)-v*sin(a), y+u*sin(a)+v*cos(a),z+h*t
    for s in (-1,1):
        emit([punkt(s*.13+u,s*.086+v,.0) for u,v in
              ((-.093,-.077),(.093,-.077),(0,.13))]+[punkt(s*.08,0,.58)],
             [(0,1,3),(1,2,3),(2,0,3)],graphite)
    p = [punkt(w*u,.155*v,t) for t,w in ((.36,.18),(.81,.248)) for u,v in
         ((-1,-1),(1,-1),(1,1),(-1,1))]
    emit(p,[(4,5,6,7)]+[(j,(j+1)%4,(j+1)%4+4,j+4) for j in range(4)],
         (navy,ochre,patina,champagne,graphite,teal)[i%6])
    p = [punkt(0,0,.78)]+[punkt(u,v,.92) for u,v in
        ((.151,0),(0,.16),(-.151,0),(0,-.16))]+[punkt(0,0,1)]
    emit(p,[(0,1+(j+1)%4,j+1) for j in range(4)] +
         [(5,j+1,1+(j+1)%4) for j in range(4)],bone if i%4 else patina)
    if i%5==1:
        block(x+.37,y,z,.32,.49,.63,titan)


def pt21_plac(blisko):
    if blisko:
        block(0,0,pt21_grunt,88.4,29.24,.21,bone,4.14)
        z = pt21_plac_z
        for s in (-1,1):
            for k in (-1,1):
                nr = 2*(k+1)+(s+1)//2
                pt21_klomb(k*20.52,s,8.94,nr)
                pt21_klomb(k*36.46,s,7.36,nr+2)
                for x in (11.71,28.46):
                    pt21_latarnia(k*x,s*12.48)
                # Otwarte dojścia pod łukami po dwóch stronach torowiska.
                for v,w,m in ((6.82,.14,champagne),(6.96,.29,brass),
                              (7.25,3.08,champagne),(10.33,.16,soft),(10.49,.31,champagne)):
                    pt21_pas([(8.05*k,s*v,z+.015),(43.61*k,s*v,z+.015)][::s*k],
                             [(8.05*k,s*(v+w),z+.015),(43.61*k,s*(v+w),z+.015)][::s*k],m)
                for u,w,m in ((8.05,.17,soft),(8.22,2.95,champagne),
                              (1.84,.17,soft),(.03,1.81,champagne)):
                    y = 10.8 if u>8 else 10.33
                    pt21_pas([(k*u,s*y,z+.015),(k*(u+w),s*y,z+.015)][::s*k],
                             [(k*u,s*14.61,z+.015),(k*(u+w),s*14.61,z+.015)][::s*k],m)
                for j,(x,y) in enumerate(((1.19,12),(9.63,10.64),(12.48,10.28),
                                          (22.5,9.12),(23.73,8.29),(31.4,7.97),
                                          (32.91,8.46))):
                    pt21_pasazer(x*k,s*(y+.17*sin(nr+j)),j+nr*7)
    else:
        emit([(u,v,pt21_plac_z) for u,v in ((-40,-14.62),(40,-14.62),(44.2,-10.48),
              (44.2,10.48),(40,14.62),(-40,14.62),(-44.2,10.48),(-44.2,-10.48))],
             [tuple(range(8))],bone)
    section('TN  /  Plac przy przystanku','plac','plac')


def zestaw_przystanku_tn():
    for blisko in (True,False):
        station('Przystanek' if blisko else 'Przystanek-LOD', 'Przystanek wewnętrznej magistrali')
        pt21_siodlo(blisko)
        for s in (-1,1):
            pt21_peron(s, blisko)
        pt21_dach(blisko)
        pt21_galeria(blisko)
        pt21_podpory(blisko)
        pt21_rotunda(blisko)
        pt21_plac(blisko)
