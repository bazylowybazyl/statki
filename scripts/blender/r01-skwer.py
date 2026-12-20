"""Trzy ogrody Terra Novy. Oś X biegnie wzdłuż ulicy, Z=0 na gruncie.
Każdy ogród zachowuje jeden kod części przy zmianie szczegółowości.
"""


def sw21_pas(a, b, m):
    """Łączy zgodne rzędy wierzchołków bez ścian wewnętrznych."""
    n = len(a)
    emit(a+b, [(i,i+1,i+1+n,i+n) for i in range(n-1)], m)


def sw21_kolo(x, y, z, rx, ry, n, kat=0):
    c, s = cos(kat), sin(kat)
    return [(x+rx*c*cos(2*pi*i/n)-ry*s*sin(2*pi*i/n),
             y+rx*s*cos(2*pi*i/n)+ry*c*sin(2*pi*i/n),z) for i in range(n)]


def sw21_owal(x, y, rx, ry, n, profil, gora, kat=0, dol=None):
    """Bryła obrotowa. Jeden przekrój na całą parapetową wstęgę i taras."""
    ost = None
    for z,r,m in profil:
        p = sw21_kolo(x,y,z,rx*r,ry*r,n,kat)
        if ost is not None:
            sw21_pas(ost+ost[:1], p+p[:1], m)
        elif dol:
            emit(p,[tuple(reversed(range(n)))],dol)
        ost = p
    if gora:
        emit(ost,[tuple(range(n))],gora)


def sw21_rzad(pts, d, h):
    wynik = []
    for i,(x,y,z) in enumerate(pts):
        a,b = pts[max(0,i-1)],pts[min(i+1,len(pts)-1)]
        dx,dy = b[0]-a[0], b[1]-a[1]
        l = math.hypot(dx,dy)
        wynik.append((x-d*dy/l,y+d*dx/l,z+h))
    return wynik


def sw21_trakt(pts, szer, m, kraweznik=False):
    a,b = (sw21_rzad(pts,k*szer/2,0) for k in (-1,1))
    sw21_pas(a,b,m)
    if kraweznik:
        sw21_pas([(x,y,max(0,z-1.1)) for x,y,z in a],a,champagne)
        sw21_pas(b,[(x,y,max(0,z-1.1)) for x,y,z in b],champagne)
        sw21_pas(sw21_rzad(pts,-szer/2,.09),sw21_rzad(pts,.88-szer/2,.09),soft)


def sw21_lipa(x, y, z, h, k, blisko=True):
    # Przesunięte względem osi i różnie spłaszczone płaty listowia.
    paleta = (foliage,sw21_listki,sw21_korony,lawn,sw21_listki)
    if not blisko:
        p = sw21_kolo(x,y,z,h*.71,h*.46,5,k*.71)
        emit(p+[(x+h*.11,y,h+z)], [(i,(i+1)%5,5) for i in range(5)],paleta[k%5])
        return
    r = h*(.29+.082*cos(k*8.46))
    a = h*.034
    emit([(x+dx,y+dy,z+b*h) for dx,dy,b in
          ((-a,-a,0),(a,-a,0),(0,a,0),(.65*a,0,.62))],
         [(0,1,3),(1,2,3),(2,0,3)], patina)
    for j in range(1+int(k%3!=0)):
        v = x+r*(.7*j-.28)
        u = y+.57*r*sin(k+2*j)
        t = h*(1-.23*j)
        s = r*(1-.36*j)
        p = [(v,u,z+.28*t)]
        for i in range(5):
            q = 2*pi*i/5+2*k
            p.append((v+s*cos(q),u+s*sin(q),z+t*(.66+.097*cos(q+3*k))))
        p.append((v+s*.33*sin(k),u,z+t))
        emit(p, [(0,1+(i+1)%5,1+i) for i in range(5)] +
             [(6,1+i,1+(i+1)%5) for i in range(5)], paleta[(k+3*j)%5])


def sw21_latarnie(pts, d, co=1):
    for i,(x,y,z) in enumerate(sw21_rzad(pts,d,0)):
        if i%co:
            continue
        # Zwężana podstawa i mleczny, rozszerzający się wieniec.
        sw21_owal(x,y,.83,.83,4,[(z,.43,None),(z+4.8,.22,brass),(z+6.46,1,strip)],champagne)
        if i%3==0:
            # Małe sylwetki od strony kanału.
            for j in (1,2):
                k = -1 if d>0 else 1
                u,v,h = x+1.6*j,y+2*k,1.66+.18*sin(i+j)
                emit([(u+dx,v,z+b*h) for dx,b in
                      ((-.19,0),(-.28,.74),(-.11,.82),(-.11,1),(.12,1),(.1,.84),(.28,.67),(.19,0))],
                     [tuple(range(8))],void)


def sw21_botanik(blisko):
    # Szlak A. Długi ogród palmowy z otwartym dolnym piętrem szkła.
    # Górne krążyny i portal od wschodu rysują się na tle nieba.
    x1,x2,y = -160,107,-8
    n = 14 if blisko else 8
    r,h = 62,68
    def luk(i, e=0):
        q = pi*i/n
        return y+(r+e)*cos(q), 5+(h+e)*sin(q)

    if blisko:
        # Nieregularny obrys skarpy zostawia prześwit między skrajem
        # szklanego dachu i alejką. Grunt dochodzi pod wszystkie drzewa.
        rabata = [(-169,-8),(-163,-58),(-148,-69),(-80,-71),(-8,-68),
                  (47,-72),(96,-69),(114,-55),(121,-8),(113,40),(96,53),
                  (37,50),(-13,50),(-66,53),(-123,49),(-147,52),(-163,41)]
        p = [(u,v,4.5) for u,v in rabata]
        sw21_pas([(u,v,0) for u,v in rabata+rabata[:1]],p+p[:1],foliage)
        emit(p,[tuple(range(len(p)))],lawn)
    else:
        sw21_owal(-25,y,173,79,8,[(0,1,None),(4.5,.95,brass)],lawn)
    a = 3 if blisko else 2
    sw21_pas([(x1,*luk(i)) for i in range(a,n-a+1)],
             [(x2,*luk(i)) for i in range(a,n-a+1)],szklo_ogrodu)
    for k,x in ((-1,x1),(1,x2)):
        emit([(x,*luk(i)) for i in range(n+1)],
             [tuple(range(n+1))[::k]], szklo_ogrodu)
        if blisko:
            # Szkielet wachlarza w szklanej lunecie z rozetą słoneczną.
            for i in range(1,n):
                emit([(x+k*2.7,y,5),(x+k*2.7,*luk(i-.083)),
                      (x+k*2.7,*luk(i+.083))],[(0,1,2)[::k]],brass)
            sw21_pas([(x+k*2.86,*luk(i,-2.62)) for i in range(n+1)][::-k],
                     [(x+k*2.86,*luk(i,-1.62)) for i in range(n+1)][::-k],strip)
            block(x+k*1.1,y,1,5,29,12,graphite,2)
            block(x+k*1.52,y,13,6.1,34,2,brass)
            block(x+k*3.59,y,3,1,15,8.5,soft)

    ile = 11 if blisko else 3
    for i in range(ile+1):
        x = x1+(x2-x1)*i/ile
        portal = i in (0,ile)
        w = 2.67 if portal else .91
        t = 2.51 if portal else 1.24
        # Na dalekim planie zostaje sama korona obręczy.
        lewy = [(x-w,*luk(j,t)) for j in range(n+1)]
        prawy = [(x+w,*luk(j,t)) for j in range(n+1)]
        sw21_pas(lewy,prawy,champagne if portal else brass)
        if blisko:
            sw21_pas([(x-w,*luk(j,-1.24)) for j in range(n+1)], lewy, patina)
            sw21_pas(prawy,[(x+w,*luk(j,-1.24)) for j in range(n+1)], patina)
            for s in (-1,1):
                block(x,y+r*s,0,5 if portal else 2.6,4.7,6.2,champagne)
    if blisko:
        for i in (3,5,7,9,11):
            a,b = luk(i,.31)
            block((x1+x2)/2,a,b-.54,x2-x1,1.62 if i!=7 else 4.1,1.13,brass)
        for s in (-1,1):
            block(-26,y+s*62,4,269,2.25,1.14,soft)
        # Parter kolumnady za pierwszym rzędem roślin.
        block(-26,y-25,4.5,250,10,26,glazing)
        block(-26,y-25,30.5,257,16,2.34,champagne)
        block(-26,y-19,9.3,247,2.4,6.5,soft)
        for i in range(18):
            u = -149+i*14.15
            sw21_lipa(u,y+15+sin(i)*10,4.5,25+9*cos(i*1.6),i+13)
            sw21_lipa(u,y+39+sin(i)*6,4.5,16+5*sin(i*1.81),i)
        ciag = [(-199+26*j,68+7*cos(j*.64),.84) for j in range(16)]
        sw21_trakt(ciag,13,bone,True)
        sw21_latarnie(ciag,-4,2)
        for i in range(13):
            sw21_lipa(-176+27*i,88+4*cos(i),0,11+5*cos(i*2),i)
        for i in range(9):
            sw21_lipa(-155+32*i,-87-4*cos(i),0,13+4*sin(i*3),i+8)
    else:
        for j in range(7):
            sw21_lipa(-133+36*j,22,4.5,32,1+j,False)
        block(-26,y+54,4.5,269,4,6,soft)

    # Mała rotunda wyjściowa mieści oranżerię na końcu alei.
    sw21_owal(154,-17,50,45,11 if blisko else 6,
              [(0,.86,None),(12,.85,glazing),(14.6,1,porcelain),(25,.56,szklo_ogrodu)],
              brass)
    if blisko:
        sw21_owal(154,-17,50,45,12,[(11,.87,None),(12,.87,strip)],None)
        for i in range(8):
            sw21_lipa(154+39*cos(pi*i/7),-17+65*sin(pi*i/7),0,22+8*sin(i*3.2),i+7)

def sw21_park(blisko):
    # Szlak B. Zatoki alei odsłaniają na przemian taflę wody, altany i kopułę.
    a = [(-203+20.3*j,32*sin(j*.44-4.1),.85) for j in range(21)]
    if blisko:
        sw21_trakt(a,18,porcelain,True)
        sw21_latarnie(a,6.7,2)
        for k,ciag in ((-1,a[1:8]),(1,a[8:11]),(1,a[12:15]),(-1,a[15:20])):
            s = sw21_rzad(ciag,k*16,-.85)
            v = sw21_rzad(s,4,0)
            sw21_pas(s,sw21_rzad(s,0,3.8),foliage)
            sw21_pas(sw21_rzad(s,0,3.8),sw21_rzad(v,0,3.8),sw21_listki)
            sw21_pas(sw21_rzad(v,0,3.8),v,foliage)
        for j,odnoga in ((2,[(-164,20),(-156,35)]),(5,[(-109,6),(-126,27)]),
                         (8,[(-29,-25),(-25,-37)]),(11,[(10,41),(-7,60),(-45,64)]),
                         (13,[(66,14),(72,-4)]),(17,[(162,18),(157,39)]),
                         (19,[(177,-12),(181,14),(178,45)])):
            sw21_trakt([(x,y,.97) for x,y in [a[j][:2]]+odnoga],5.2,champagne,True)
        # Ławki obrócone stycznie do alei, po stronie przeciwnej do latarń.
        skraj = sw21_rzad(a,-6.8,.31)
        for j in (3,7,10,16):
            x,y,z = skraj[j]
            t = math.atan2(skraj[j+1][1]-skraj[j-1][1],skraj[j+1][0]-skraj[j-1][0])
            dx,dy = 3*cos(t),3*sin(t)
            beam((x-dx,y-dy,z),(x+dx,y+dy,z),1,champagne,.62)
            x += .39*sin(t)
            y -= .39*cos(t)
            beam((x-dx,y-dy,z+.6),(x+dx,y+dy,z+.6),.21,brass,.62)

    x,y = 74,-45
    n = 14 if blisko else 7
    # Podłużne żebra schodzą na zewnątrz w kształcie kielicha.
    if blisko:
        sw21_owal(x,y,60,44,n,[(0,.86,None),(4,1,champagne),
                              (5,.97,strip),(6.2,.95,brass)],lawn)
        sw21_owal(x,y,60,44,n,[(19,.94,None),(32,.79,szklo_ogrodu),
                              (45,.53,szklo_ogrodu),(49,.27,szklo_ogrodu),
                              (50,.24,brass)],glass)
        for i in range(n):
            t = i*2*pi/n
            p=[]
            for w in (.023,-.023):
                p.append([(x+60*r*cos(t+w),y+44*r*sin(t+w),h) for r,h in
                          ((1.09,0),(.96,19.5),(.81,32),(.55,45),(.27,50))])
            sw21_pas(*p,champagne if i%2==0 else brass)
        for i in range(13):
            sw21_lipa(x+38*cos(i*2.7),y+24*sin(i*2.7),6.2,15+4*sin(i),i)
        for i in range(-2,3):
            block(x+i*12,y,7,9,15,9,soft)
    else:
        sw21_owal(x,y,60,44,n,[(0,1,None),(19,.94,soft),(39,.64,szklo_ogrodu),
                              (50,.24,szklo_ogrodu)],brass)

    # Kawiarnie w łupinowych pawilonach z wysuniętym, jasnym okapem.
    for j,(u,v,w) in enumerate(((-143,41,38),(156,54,30))):
        if blisko:
            sw21_owal(u,v,w,.69*w,11,[(0,.76,None),(1.6,.81,champagne),
                        (2,.68,brass),(11,.62,glazing),(12,.84,strip),
                        (14,1,porcelain),(19.8,.56,brass)],szklo_ogrodu,.42)
            sw21_owal(u,v,w*1.35,w*.99,11,[(0,1,None),(.69,1,bone)],bone,.42)
            for i in range(11):
                t = 2*pi*i/11
                sw21_lipa(u+(w+6)*cos(t),v+(w*.85+7)*sin(t),0,
                          12.5+5*cos(24*t),i+j*4)
        else:
            sw21_owal(u,v,w,.69*w,6,[(0,.8,None),(12,.9,glazing),
                      (19.8,.56,porcelain)],brass,.42)

    # Zaciszne oczko z wyspą. Złoty pierścień wyznacza suchy brzeg.
    u,v = -38,-63
    if blisko:
        sw21_owal(u,v,53,28,17,[(0,1,None),(.64,.99,brass),
                  (.7,.96,soft),(.81,.94,champagne)],water,.18)
        sw21_owal(u+7,v+1,19,10,11,[(0,1,None),(2,.87,champagne)],lawn,-.23)
        for i in range(4):
            sw21_lipa(u-4+7.13*i,v+4*cos(i),2,11+14*sin(.97*i),2+i)
        for i in range(14):
            sw21_lipa(-195+i*14.77,-73+15*sin(i),0,17+10*cos(i),i+5)
        for i in range(15):
            sw21_lipa(-84+i*12.82,57+22*sin(i*.36),0,20+6*sin(3.3*i),i)
            sw21_lipa(-91+i*12.69,83+8*sin(i*.65),0,13+7*cos(2.15*i),i+7)
        for i in range(8):
            sw21_lipa(154+i*5,-43+32*sin(i*2.13),0,17+6*cos(i),i+21)
    else:
        sw21_trakt(a[::2],19,champagne)
        for j in range(9):
            sw21_lipa(-172+j*41,64*cos(j*2.24),0,26,j,False)

def sw21_wiszace(blisko):
    # Szlak C. Zawieszone liście palmowe spięte kładką, nad nimi astrolabium.
    # Osie kolumn trafiają w każdą z elips, włącznie z ogrodami wspornikowymi.
    for u,v,h,g in ((-49,-7,79,24),(126,10,49,17)):
        sw21_owal(u,v,g,g*.9,12 if blisko else 6,
                  [(0,1.3,None),(h,.78,glazing)],brass)
        if blisko:
            for j in range(7):
                t = 2*pi*j/7
                p = (u+1.23*g*cos(t),v+1.12*g*sin(t),.55)
                q = (u+.78*g*cos(t),v+.7*g*sin(t),h)
                beam(p,q,3.8,champagne,5)
    poziomy = ((-80,6,19,89,55,-.35),(-23,-20,48,75,47,-.28),
               (-65,-2,79,66,35,.54),(102,17,26,74,43,-.17),(139,2,49,52,39,.32))
    for j,(u,v,z,r,d,t) in enumerate(poziomy):
        if blisko:
            sw21_owal(u,v,r,d,13,
                      [(z-12,.52,None),(z-4,.93,champagne),(z-1.6,1,porcelain),
                       (z-.8,.98,strip),(z,.95,brass)],lawn,t,titan)
            sw21_owal(u,v,r,d,13,[(z-11,.185,None),(z+6,.25,glazing),
                      (z+8,.33,porcelain)],foliage,t)
            for i,(x,y,_) in enumerate(sw21_kolo(u,v,z,.68*r,.68*d,12,t)):
                if j==2 and abs(y+7)<11:
                    continue
                sw21_lipa(x,y,z,10+6*cos(1.76*i+4*j),i+j*7)
        else:
            sw21_owal(u,v,r,d,6,[(z-13,.41,None),(z,1,champagne)],foliage,t,titan)
    if blisko:
        # Pasaż łączy dwie kolumny. Dojazd zachodni kończy się przy posadzce.
        for pts in ([(-39,-11,48.2),(7,6,48.3),(48,24,48.6),(77,30,48.8),
                      (106,26,49.05),(141,7,49.7)],
                    [(-203,59,.84),(-181,72,5.3),(-150,79,11),(-114,76,15.87),
                     (-89,54,19.2),(-74,26,19.4)]):
            sw21_trakt(pts,12,porcelain,True)
            sw21_latarnie(pts,-5.5,2)
            for x,y,z in pts[1:-1:2]:
                drum(x,y,0,3.42,z-.04,champagne,5,2.4)
        for i in range(13):
            sw21_lipa(-160+25*i,-78+7*sin(i*1.28),0,17+10*cos(i),7+i)
        for i in range(9):
            sw21_lipa(-55+29*i,76+9*cos(1.84*i),0,17+10*sin(2*i),i)
        sw21_owal(-51,-7,82,66,15,[(0,1,None),(1,.96,porcelain)], water)
    # Pierścień obserwatorium rozpięty nad belwederem.
    n = 26 if blisko else 12
    def obrecz(r, w):
        return [(-49+r*cos(2*pi*i/n),-7+w+r*.18*sin(2*pi*i/n),102+r*sin(2*pi*i/n))
                for i in range(n+1)]
    sw21_pas(obrecz(26,2.61),obrecz(26,-2.61),champagne)
    sw21_pas(obrecz(22.5,2.61),obrecz(26,2.61),brass)
    if blisko:
        sw21_pas(obrecz(22.5,-2.61),obrecz(22.5,2.61),strip)
        sw21_pas(obrecz(26,-2.61),obrecz(22.5,-2.61),brass)
        beam((-49,-13,79),(-49,-6,104),3,brass)
        sw21_owal(-49,-7,8,7.88,12,
                  [(94,.38,None),(98,.85,brass),(102,1,enamel),(107,.76,brass),
                   (110,.38,strip)],champagne)
    else:
        beam((-49,-13,79),(-49,-6,104),3,brass)
        drum(-49,-7,95,7,14,enamel,6)
        sw21_pas(obrecz(22.5,-2.61),obrecz(22.5,2.61),strip)


def zestaw_skwerow_tn():
    global sw21_listki, sw21_korony
    sw21_listki = mat('TN • lipa',(.118,.362,.105),.01,.71)
    sw21_korony = mat('TN • młode liście',(.297,.428,.142),.01,.66)
    for i,(nazwa,kod,buduj) in enumerate((
            ('Palmarium','botanik',sw21_botanik),
            ('Aleja altan','park',sw21_park),
            ('Ogrody wiszące','tarasy',sw21_wiszace))):
        for blisko in (True,False):
            station('Skwer-'+str(i)+('' if blisko else '-LOD'),nazwa)
            buduj(blisko)
            section('TN  /  '+nazwa, kod, 'ogrod')
