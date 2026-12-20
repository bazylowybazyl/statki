"""Dominanty centrum Terra Novy. Metry od ulicy, front +Y, fundament do Z=-4.
Kody montażu i sygnatury kondygnacji jak w r01-wiezowce.py.
"""


def gora21_kolo(n):
    return [(cos(i*2*pi/n),sin(i*2*pi/n)) for i in range(n)]


def gora21_pas(przekroje,material):
    """Pełna bryła, także na przejściu żebra ze ściany w sklepienie."""
    n = len(przekroje[0])
    v = [p for pr in przekroje for p in pr]
    f = [tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))]
    for j in range(0,len(v)-n,n):
        for i in range(n):
            a,b = j+i,j+(i+1)%n
            f.append((a,b,b+n,a+n))
    emit(v,f,material)


def gora21_wejscie(x,y,w):
    # Niski cokół tylko w szerokości otwieranego portyku.
    block(x,y,0,w+3,10,2,champagne,3)
    block(x,y,2,w,8,10.5,glazing)
    block(x,y+.4,12.4,w+6,11.8,1.94,porcelain,4)
    for s in (-1,1):
        block(x+s*(w/2-.83),y+4,2,1.74,2.1,10.7,brass)
    block(x,y+5.73,12.1,w-3,.93,.97,strip)


def gora21_pioro(nr,lod):
    # Skrzydła schodzą do wspólnego holu po różnych torach. Każde
    # ma własny punkt załamania korony i osobne żebro po stronie ulicy.
    x,y,a,b,h,dx,dy,s = (
        (6,-18,36,43,630,-20,11,1),
        (-56,2,28,34,472.5,12,8,-1),
        (55,13,28,35,346.5,-11,11,1))[nr]
    def profil(t):
        k = max(0,(t-.63)/.37)
        skos = k*k*(.75+.25*k)
        u = t*.34+skos*.66
        return 34+(h-34)*t,a*(1-.57*skos),b*(1-.45*skos),x+dx*u,y+dy*u
    if lod:
        kroki = (0,.66,.9,1) if nr==0 else (0,.77,1)
        p = [(z,rx*1.065,ry*1.105,c,d) for z,rx,ry,c,d in map(profil,kroki)]
        hull(gora21_kolo(6),p,glazing)
        return
    p = [profil(t) for t in (0,.61,.77,.89,.967,1)]
    hull(gora21_kolo(12),p,glazing)
    # Pionowe, podświetlone opaski prowadzą wzrok aż na asymetryczny szczyt.
    kwadrat = [(-1,-1),(1,-1),(1,1),(-1,1)]
    for strona in (-1,1):
        rzad = [(z,3.8,3.6,c+s*rx*.5,d+strona*ry*.87) for z,rx,ry,c,d in p]
        hull(kwadrat,rzad,porcelain)
        if strona==1:
            hull(kwadrat,[(z,1.13,.91,c,d+3.33) for z,_,_,c,d in rzad],strip)
    hull(kwadrat,[(z,3.7,7.86,c+s*rx,d) for z,rx,ry,c,d in p],champagne)
    # Pierścienie instalacyjne zamykają grupy kondygnacji.
    for j,t in enumerate((.19,.44,.67,.866)):
        z,rx,ry,c,d = profil(t)
        z = round(z/PIETRO_TN)*PIETRO_TN
        drum(c,d,z-1.6,rx+3.1,3.46,brass if j%2 else champagne,9,sy=ry/rx)
    z,rx,ry,c,d = p[-1]
    drum(c,d,z-1.4,rx+4.4,5.8,porcelain,8,sy=ry/rx)
    drum(c,d,z+4.2,rx+1.6,1.6,brass,8,sy=ry/rx)
    if nr==0:
        drum(c,d,z+5.71,12,6.42,szklo_ogrodu,10,7.1,sy=1.38)
        drum(c,d,z+12,5.2,21.5,champagne,6,1.39)
        drum(c,d,z+33.3,1.8,2.2,alert,6)
    else:
        drum(c,d,z+5.65,rx,1.33,foliage,8,sy=ry/rx)
        for i in (-1,1):
            nasadzenie(c,d+i*7.7,z+6.97,6.65,10.7+1.24*i,130+nr*4+i)


def gora21_trzy(lod):
    # Eliptyczny ogród na dachu hali wejściowej, z szybem widokowym w osi ulicy.
    majdan = gora21_kolo(8 if lod else 14)
    hull(majdan,[(-4,90,66,0,-1),(40,93,67,0,-1)],glazing)
    for k in range(3):
        gora21_pioro(k,lod)
    if lod:
        block(-12,13,29,17,53,592,porcelain)
        block(-14,-7,623,11,16,42.5,champagne)
        return
    hull(majdan,[(37.2,94.5,70,0,-1),(42.5,94.5,70,0,-1)],porcelain)
    hull(majdan,[(42.4,92.5,67.5,0,-1),(43.61,92.5,67.5,0,-1)],foliage)
    for i,(x,y) in enumerate(((-51,45),(-30,48),(-11,54),(6,51),(23,48),
                               (43,54),(-58,-43),(49,-43))):
        nasadzenie(x,y,43.6,7.3+.64*(i%4),11.5+3.38*sin(i*3.86),75+i)
    # Szklana kaseta wind wychodzi przed wspólne atrium. Złota oprawa
    # przechodzi w pionowe tory dla kapsuły obserwacyjnej.
    block(-12,9,22,18,53,601,champagne,6)
    block(-12,33,38,12.2,10,574,graphite)
    for s in (-1,1):
        block(-12+s*5.3,38,41,1.18,2,569,strip)
    drum(-12,37,466,10,28,glazing,8)
    for z in (465,493):
        drum(-12,37,z,11,3.7,brass,8)
    drum(-12,37,490.5,10.6,2.8,soft,8)
    gora21_wejscie(-7,67,34)


def gora21_sklepienie(lod):
    # Obie wieże tworzą jeden łuk. Wysokość sklepienia jest większa niż
    # promień w rzucie, więc fasady zbiegają się wysoko nad pomostem.
    n = 3 if lod else 7
    os = [(1,0,-4)]
    for i in range(2*n+1):
        a = i*pi/(2*n)
        os.append((cos(a),sin(a),282))
    os.append((-1,0,-4))

    def pasmo(p,m):
        gora21_pas([[((56+u)*a,-8+t*(1-.18*b),z+(137+u)*b)
                     for u,t in p] for a,b,z in os],m)
    if lod:
        pasmo([(-28,-45),(32,-45),(32,45),(-28,45)],glazing)
        pasmo([(-30,-45),(-21,51),(-34,47)],porcelain)
    else:
        pasmo([(-29,-25),(-22,-39),(-8,-44),(14,-44),(25,-37),(29,-22),
               (29,22),(25,37),(14,44),(-8,44),(-22,39),(-29,25)],glazing)
        # Złote podniebienie, ciepłe światło od spodu i pasma żeber.
        pasmo([(-31,-22),(-26,-22),(-26,22),(-31,22)],brass)
        pasmo([(-32,-7),(-30,-7),(-30,7),(-32,7)],strip)
        pasmo([(-25,33),(-15,36),(-15,46),(-25,45)],porcelain)
        pasmo([(21,32),(27,29),(30,40),(23,43)],champagne)
        pasmo([(26,-26),(33,-22),(33,15),(26,16)],porcelain)
        for s in (-1,1):
            # Gzymsy instalacyjne poniżej nasady sklepienia.
            for j in (38,59,76):
                block(56*s,-8,j*PIETRO_TN-1.6,64,94,3.8,champagne,18)
            block(s*84,-23,14,4,8,255,brass)
            block(s*87,-23,24,2.7,3.2,240,soft)
    # Panoramiczny belweder nad zwornikiem.
    if lod:
        block(0,-8,433,66,72,31.45,champagne)
    else:
        roundbox(0,-8,431,68,76,8,porcelain,18,2)
        roundbox(0,-8,438,53,66,22,glazing,17,2)
        roundbox(0,-8,459,57,71,5.45,champagne,18,2)


def gora21_przeswit(lod):
    gora21_sklepienie(lod)
    for s,h in ((-1,126),(1,91)):
        x = s*46
        if lod:
            block(x,28,-4,69,67,h+6,glazing)
            continue
        drum(x,28,-4,39,h+4,glazing,12,34,.86)
        for z in (h*.5,h-2):
            drum(x,28,z,40,4,champagne if z<h*.6 else porcelain,12,sy=.86)
        drum(x,28,h+1.9,37.5,1.16,foliage,10,sy=.86)
        for j in range(3):
            nasadzenie(x+15*(j-1),49.5-2*abs(j-1),h+3.04,7.36,10.5+2.5*j,106+5*s+j)
        gora21_wejscie(x,59,27)
    # Dwustronne podparcie mostu zostawia wolną oś pomiędzy kolumnami.
    block(0,2,155,91,47,19,glazing)
    if not lod:
        block(0,2,152,91,52,4,brass)
        block(0,2,173.6,93,55,3.8,porcelain)
        block(0,2,177.31,55,52,1.29,lawn)
        block(0,28,173.1,61,3,1.67,strip)
        for s in (-1,1):
            for q in (-1,1):
                beam((s*37,q*16,126),(s*9,q*16,155),4.6,champagne,7.4)
            nasadzenie(s*12,6,178.56,6.3,11.3,152+s)


def zestaw_gor_tn():
    for nr,nazwa,model in ((10,'Trzy szczyty',gora21_trzy),
                           (11,'Prześwit',gora21_przeswit)):
        for lod in (False,True):
            station('Wieza-%d%s' % (nr,'-LOD' if lod else ''),nazwa)
            model(lod)
            section('TN  /  '+nazwa+(' z daleka' if lod else ''),'wieza','wieza')
