"""Domy Alei Terra Novy. Oś wejścia biegnie od ulicy (+Y) do holu.
Rzędne w metrach, dolna krawędź fundamentu na −4, próg na +2.
"""


def ale21_sad(x,y,z,rx,ry,kat,liczba,k):
    c,s = cos(kat),sin(kat)
    p = [(rx*cos(a)*c-ry*sin(a)*s,rx*cos(a)*s+ry*sin(a)*c)
         for a in (i*pi/5 for i in range(10))]
    hull(p,[(z-.23,1,1,x,y),(z+.38,.97,.94,x,y)],lawn)
    for i in range(liczba):
        u = rx*(1.55*(i+.5)/liczba-.775)
        v = .15*ry*cos(3*i+k)
        h = 8.3+4.4*(.5+.5*sin(k+i*4.2))
        nasadzenie(x+u*c-v*s,y+u*s+v*c,z+.36,h*.64,h,100*k+i)


def ale21_lampa(x,y,z):
    drum(x,y,z-.18,.29,5.9,patina,4,.17)
    drum(x,y,z+5.61,.39,1.34,strip,5,.65)


def ale21_pochylnia(x,y,dx):
    # Podejście wachlarzowe. Boczne mosiężne prowadnice biegną do podcieni.
    p = [(x-12,y,-1),(x+12,y,-1),(x+dx+16,76,-1),(x+dx-16,76,-1)]
    emit(p+[(a,b,2.035 if j < 2 else .035) for j,(a,b,_) in enumerate(p)],
         [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],bone)
    for s in (-1,1):
        beam((x+s*11.8,y,2.035),(x+dx+s*15.8,76,.035),.39,brass,.23)
        ale21_lampa(x+s*15,y-2.8,2)


def ale21_parter(nr,lod):
    # Dwa różne obrysy. Łuk pierzei i wysunięty narożnik opierają się
    # na kielichowych filarach ustawionych zgodnie z biegiem chodnika.
    if nr == 6:
        p = [(-89,-23),(-72,-48),(-48,-65),(21,-69),(62,-51),(81,-27),
             (90,7),(87,25),(77,43),(58,54),(35,61),(-15,61),
             (-38,53),(-63,51),(-82,37),(-90,12)]
        filary = [(-79,25,-2),(-61,42,1),(-32,48,3),(-13,54,-1),
                  (32,54,1),(57,47,-2),(78,31,2)]
        x,y,dx = 9,61,-5
    else:
        p = [(-86,-16),(-71,-47),(-45,-60),(-1,-68),(41,-65),(78,-52),
             (90,-30),(88,0),(76,29),(60,42),(37,46),(11,58),
             (-3,63),(-49,63),(-72,52),(-86,36)]
        filary = [(-77,36,-2),(-49,55,-1),(-6,56,1),(16,48,3),
                  (42,39,2),(65,31,-1),(78,10,-1)]
        x,y,dx = -26,63,7
    if lod:
        hull(p[::2],[(-4,1,1,0,0),(31.5,1,1,0,0)],champagne)
        return
    mniej = (2,5,7,9,13) if nr == 6 else (2,4,7,11,14)
    p = [pkt for i,pkt in enumerate(p) if i not in mniej]
    hull(p,[(-4,.963,.955,0,0),(2,1,1,0,0)],bone)
    # Hol, przeszklony pasaż cofnięty pod nadwieszoną antresolą i drzwi.
    roundbox(0,-7,1.84,136,85,15.2,glazing,26,2)
    block(x,36,1.87,20,6.6,11.45,graphite,1.8)
    block(x,39.12,2,16,1.18,9.3,glazing)
    block(x,39.8,11.1,18,1.36,.74,strip)
    for s in (-1,1):
        block(x+s*8.4,39.3,1.95,1.08,1.15,9.5,brass)
    for a,b,q in filary:
        hull([(-1,-1),(1,-1),(1,1),(-1,1)],
             [(1.85,1.64,1.86,a,b),(12,1.28,1.63,a+q*.5,b),
              (16.21,8.48,2.38,a+q,b)],champagne)
    ale21_pochylnia(x,y,dx)
    hull(p,[(15.91,1,1,0,0),(17.65,1,1,0,0)],porcelain)
    hull(p,[(17.53,.967,.952,0,0),(29.98,.967,.952,0,0)],glazing)
    hull(p,[(29.66,1,1,0,0),(31.5,1,1,0,0)],champagne)
    if nr == 6:
        ale21_sad(-38,45,31.5,23,5.9,.13,4,61)
        ale21_sad(15,51,31.5,32,7,.01,6,62)
        ale21_lampa(-11,45,31.5)
    else:
        ale21_sad(-29,53,31.5,28,6.1,-.03,5,71)
        ale21_sad(69,-19,31.5,24,7,1.61,4,72)
        ale21_lampa(2,52,31.5)


def ale21_bryla(profil,n=6):
    # Odległy obrys po obwodzie szkła. Korony zachowują prześwity i podział.
    p = [(1.085*cos(i*2*pi/n),1.122*sin(i*2*pi/n)) for i in range(n)]
    hull(p,[(z,w/2,d/2,x,y) for z,x,y,w,d,r in profil],glazing)


def ale21_luk(lod):
    # Wspólny pion rozdziela się nad transferem. Obie połowy szklanej
    # korony są wycięte po innych łukach, ze szczeliną widoczną z ulicy.
    duzy = [(30,-17,-8,76,80,27),(425,-17,-8,76,80,27),
            (475,-18,-8,74,79,27),(514,-21,-8,68,77,25),
            (544,-26,-8,58,73,23),(556,-31,-8,48,70,21)]
    maly = [(30,39,-4,45,73,20),(355,39,-4,45,73,20),
            (420,43,-4,37,71,16),(473,42,-4,34,67,15),
            (506,38,-4,29,60,13),(519,33,-4,21,56,10)]
    if lod:
        ale21_bryla([duzy[i] for i in (0,1,3,5)])
        ale21_bryla([maly[i] for i in (0,3,5)])
        block(-31,-8,555,47,63,14,champagne)
        wtz_zebro([(-27,29,31),(-31,27,556)],8,11,porcelain)
        return
    wtz_korpus(duzy,glazing,2)
    wtz_korpus(maly,glazing,2)
    grzbiet = [duzy[j] for j in (0,1,3,5)]
    for s in (-1,1):
        a = [(x-w*.5+r,y+s*d*.5,z) for z,x,y,w,d,r in grzbiet]
        wtz_zebro(a,8,7.2,porcelain)
        wtz_zebro([(x,y+3.45*s,z) for x,y,z in a],2.42,1.3,strip)
        b = [(x+w*.5-r,y+s*d*.5,z) for z,x,y,w,d,r in grzbiet]
        wtz_zebro(b,3.8,5.7,brass)
        c = [(x,y+s*d*.5,z) for z,x,y,w,d,r in maly]
        wtz_zebro(c,5.43,5.72,champagne)
    # Pion nocny na zewnętrznym łuku nosi światło także w bocznym widoku.
    d = [(x+w*.5,y,z) for z,x,y,w,t,r in maly]
    wtz_zebro(d,7,18,porcelain)
    wtz_zebro([(x+3.48,y,z) for x,y,z in d],1.3,3.3,soft)
    block(-55,-8,30,7,22,524,porcelain)
    block(-58.4,-8,32,1.6,4.7,517,brass)
    for j in (32,61):
        roundbox(-17,-8,j*PIETRO_TN-.7,79,83,1.91,champagne,28,2)
        roundbox(39,-4,j*PIETRO_TN-.7,48,76,1.91,champagne,21,2)
    # Wiszący skwer na poziomie przesiadkowym.
    roundbox(1,-1,316,137,111,4.1,porcelain,39,2)
    ale21_sad(-3,44,320.1,32,6,0,6,63)
    ale21_lampa(31,43,320.1)
    roundbox(-31,-8,555.1,52,74,5.1,porcelain,23,2)
    roundbox(-31,-8,559.9,42,62,7.2,glazing,18,2)
    roundbox(-31,-8,566.7,44,64,2.3,brass,18,2)
    roundbox(33,-4,518.4,26,61,5,champagne,12,2)
    block(33,-4,523.1,12,36,1.5,vent,4)


def ale21_kapsula(lod):
    # Otwarta galeria między soczewkami. Szyb wind jest odsunięty na tył.
    dol = [(30,51,43,-5,-9),(62,61,51,-5,-9),
           (134,61,51,-5,-9),(161,55,48,-5,-9)]
    gora = [(191,50,45,-5,-9),(219,60,51,-5,-9),
            (301,60,51,-5,-9),(341,55,48,-7,-9),
            (367,46,43,-10,-9),(382,32,34,-15,-9)]
    pioro = [(45,-9,30),(57,-9,64),(57,-9,260),
             (59,-9,308),(67,-9,355),(63,-9,388),(53,-9,407)]
    if lod:
        p = [(1.08*cos(i*pi/3),1.142*sin(i*pi/3)) for i in range(6)]
        hull(p,[(30,57,50,-5,-9),(161,59,51,-5,-9)],glazing)
        hull(p,[(191,56,49,-5,-9),gora[2],gora[5]],glazing)
        block(7,-24,160,52,35,33,champagne)
        block(-15,-9,381,49,49,17,champagne)
        wtz_zebro([pioro[i] for i in (0,4,6)],12,21,porcelain)
        return
    p = [(cos(i*pi/6),sin(i*pi/6)) for i in range(12)]
    hull(p,dol,glazing)
    hull(p,gora,glazing)
    roundbox(7,-24,158,53,37,39,glazing,17,2)
    for z,rx,ry in ((157,67,61),(189,59,54)):
        hull(p,[(z,rx,ry,-5,-9),(z+4.8,rx,ry,-5,-9)],porcelain)
        hull(p,[(z-1.6,rx-2,ry-2,-5,-9),(z+.21,rx-2,ry-2,-5,-9)],soft)
    ale21_sad(-11,29,161.8,26,8.5,.05,5,73)
    ale21_lampa(-41,23,161.8)
    ale21_lampa(30,26,161.8)
    # Pióro jest zwężone u nasady. W górze odchodzi w bok i zawija się
    # ku środkowi latarni. Prześwit oddziela je od górnych kondygnacji.
    wtz_zebro(pioro,12,22,porcelain)
    wtz_zebro([(x+5.9,y,z) for x,y,z in pioro],1.53,5,strip)
    wtz_zebro([(x,y+11,z) for x,y,z in pioro[2:]],4.7,1.88,brass)
    for i in (2,4,8,10):
        a = i*pi/6
        os = [(x+rx*cos(a),y+ry*sin(a),z) for z,rx,ry,x,y in dol[:2]+gora[1:]]
        wtz_zebro(os,5.4,6.1,champagne)
        if i == 2:
            wtz_zebro([(x+3*cos(a),y+3*sin(a),z) for x,y,z in os],1.46,1.8,strip)
    for j in (26,74):
        hull(p,[(j*PIETRO_TN-.55,62,52,-5,-9),
                (j*PIETRO_TN+1.31,62,52,-5,-9)],brass)
    drum(-15,-9,381,38,5.5,porcelain,10)
    drum(-15,-9,386.37,30,9,glazing,10,25)
    drum(-15,-9,394.95,28,3.05,brass,10,23)
    drum(-15,-9,397.72,12,2.4,strip,6,8)


def zestaw_alei_tn():
    for nr, nazwa, wieza in ((6,'Bliźniacze łuki',ale21_luk),(7,'Pióro',ale21_kapsula)):
        for lod in (False,True):
            station(f'Wieza-{nr}' + ('-LOD' if lod else ''),nazwa)
            ale21_parter(nr,lod)
            wieza(lod)
            section('TN  /  Aleja  /  '+nazwa+(' z daleka' if lod else ''),'wieza','wieza')
