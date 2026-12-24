"""Niewielkie place przy ulicach Arkadii. Oś X wzdłuż drogi, front od +Y.
Jednostki w metrach. Rośliny należą do obiektu, w oddaleniu ich zwarty
obrys rysuje wspólna siatka pawilonu.
"""


witryna_placu = witryna_tn('pawilon na placu', 7.2, 7.4, .68)


def pm21_plac(nr,daleko):
    # Załamania przy wejściach i odrębne wypukłości w miejscach rabat.
    obrys = (
        [(-53,-3),(-51,-16),(-41,-25),(-19,-28),(1,-26),(18,-29),
         (40,-28),(49,-19),(53,-6),(50,7),(42,17),(25,22),
         (7,30),(-10,27),(-33,26),(-48,18)],
        [(-53,2),(-51,-15),(-41,-25),(-24,-30),(-8,-28),(11,-24),
         (29,-27),(46,-21),(53,-8),(51,7),(44,15),(35,18),
         (14,28),(-6,29),(-31,26),(-47,18)],
        [(-52,0),(-50,-13),(-40,-20),(-26,-23),(-8,-29),(9,-30),
         (29,-25),(45,-19),(52,-8),(53,7),(45,19),(31,25),
         (5,29),(-11,27),(-30,25),(-46,16)]
    )[nr]
    if daleko:
        hull(obrys[::2],[(-1.6,1,1,0,0),(.84,1,1,0,0)],bone)
    else:
        hull(obrys,[(-1.6,1,1,0,0),(.58,1,1,0,0)],patina)
        hull(obrys,[(.53,.998,.998,0,0),(.84,.988,.982,0,0)],bone)


def pm21_wyciagnij(rzedy,m,schody=False):
    """Pełna bryła z kolejnych przekrojów poprzecznych."""
    n = len(rzedy[0])
    v = [p for r in rzedy for p in r]
    if schody:
        # Boki schodów dzielimy wachlarzem od dolnego narożnika.
        # Automatyczna triangulacja łączyłaby współliniowe noski stopni.
        f = []
        for i in range(2,n):
            j = (i+1)%n
            f.extend(((1,j,i),(1+n,i+n,j+n)))
    else:
        f = [tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))]
    for i in range(0,len(v)-n,n):
        for j in range(n):
            a,b = i+j,i+(j+1)%n
            f.append((a,b,b+n,a+n))
    emit(v,f,m)


def pm21_elipsa(x,y,z,rx,ry,h,m,n=12,kat=0):
    p = []
    for i in range(n):
        a = i*2*pi/n
        p.append((rx*cos(a)*cos(kat)-ry*sin(a)*sin(kat),
                  rx*cos(a)*sin(kat)+ry*sin(a)*cos(kat)))
    hull(p,[(z,1,1,x,y),(z+h,1,1,x,y)],m)


def pm21_rabata(x,y,a,b,kat,rozk,seed,daleko):
    c,s = cos(kat),sin(kat)
    if daleko:
        # Zbiorcza sylwetka kilku koron o różnej wysokości.
        h = max(t[2] for t in rozk)
        p = [(x,y,.6)]
        for u,v in ((a,0),(.06*a,b),(-a,0),(-.12*a,-b)):
            p.append((x+c*u-s*v,y+s*u+c*v,1.3+h*.55))
        p.append((x+.17*a*c,y+.17*a*s,h+1.21))
        f = []
        for j in range(4):
            q,r = 1+j,1+(j+1)%4
            f.extend(((0,r,q),(q,r,5)))
        emit(p,f,foliage if seed%3 else lawn)
        return
    pm21_elipsa(x,y,.76,a,b,.56,champagne,10,kat)
    pm21_elipsa(x,y,1.27,a-.48,b-.48,.26,lawn,10,kat)
    for i,(u,v,h) in enumerate(rozk):
        k = seed*7+i
        nasadzenie(x+c*u-s*v,y+s*u+c*v,1.5,h*(.607+.072*cos(k)),h,k)


def pm21_lampa(x,y):
    drum(x,y,.72,.24,4.1,patina,4,.17)
    drum(x,y,4.78,.44,1.33,strip,5,.59)
    drum(x,y,6.04,.71,.24,brass,5,.65)


def pm21_kolebka(x,w,r,h,m,n):
    p = [(-8+r*cos(i*pi/n),6.85+h*sin(i*pi/n)) for i in range(n+1)]
    pm21_wyciagnij([[(u,y,z) for y,z in p] for u in (x-w/2,x+w/2)],m)


def pm21_ogrod(daleko):
    pm21_plac(0,daleko)
    if daleko:
        block(-2,-8,.53,69,28,6.47,witryna_placu)
        pm21_kolebka(-2,69,14.4,16.9,szklo_ogrodu,5)
        drum(6,4,.61,14,30.4,szklo_ogrodu,7,9)
        block(-2,6,6.4,70,2,1.34,champagne)
    else:
        roundbox(-2,-8,.66,72,30,6.2,witryna_placu,5,2)
        roundbox(-2,-8,6.35,73,30.8,1.04,champagne,5,2)
        pm21_kolebka(-2,67.8,13.8,16.4,szklo_ogrodu,10)
        for i in range(9):
            pm21_kolebka(-35.9+i*8.475,.92 if i%4==0 else .45,
                         14.14,16.94,porcelain if i%4==0 else brass,10)
        for s in (-1,1):
            block(-2,-8+14*s,7.14,67.8,.85,.66,patina)
            block(-2,-8+14.4*s,7.18,67.4,.31,.41,soft)
            block(-2,-8+9.75*s,18.3,67.5,.57,.53,brass)
        block(-2,-8,23.01,68.2,1.31,.67,champagne)
        # Latarnia wchodząca w południową połać. Dolny wykusz od strony placu.
        drum(6,4,.77,12.5,17.4,witryna_placu,14)
        drum(6,4,7,13.3,1.08,porcelain,14)
        drum(6,4,16.82,13.6,1.41,brass,14)
        p = [(cos(i*pi/7),sin(i*pi/7)) for i in range(14)]
        hull(p,[(18,12.1,12.1,6,4),(25,11.86,11.86,6,4),
                (30.4,6.2,6.2,6,4)],szklo_ogrodu)
        drum(6,4,30.2,6.68,.74,champagne,12)
        drum(6,4,30.9,4.8,1.53,brass,10,1.38)
        drum(6,4,32.33,1.29,.49,soft,8)
        for j in range(7):
            a = (j+.5)*pi/7
            x,y = 6+12.13*cos(a),4+12.13*sin(a)
            block(x,y,.71,.61,.66,24.24,brass)
            beam((x,y,24.7),(6+6.46*cos(a),4+6.46*sin(a),30.6),.5,champagne)
        roundbox(6,16,.68,13,8,4.24,witryna_placu,3.8,2)
        roundbox(6,16,4.87,14.2,9.3,.75,porcelain,4,2)
        block(6,20.36,4.76,8.16,.52,.32,strip)
        for q in (-1,1):
            block(6+3*q,19.74,.81,.41,.69,4.11,patina)
            pm21_lampa(6+8*q,20.5)
    pm21_rabata(-23,17,17,6.2,.03,[(-10,.2,9.5),(1,1,14),(10,-1,10)],7,daleko)
    pm21_rabata(30,12,12,5.5,-.29,[(-6,0,11.3),(4,1,12.4)],8,daleko)
    for s in (-1,1):
        pm21_rabata(44.6*s,-7,11,4.6,pi/2,[(-5,0,10.4),(4,.4,12)],11+s,daleko)


def pm21_orbita():
    # Rzeźba w wodzie. Skręcony pierścień i perła na smukłej łodydze.
    v,f = [],[]
    for i in range(16):
        t = i*pi/8
        for r,d in ((-.36,-.38),(.36,-.38),(.36,.38),(-.36,.38)):
            x = (7+r)*cos(t)
            v.append((26+x,4+.39*x+d,9.24+(6.5+r)*sin(t)))
        for j in range(4):
            a,b = 4*i+j,4*i+(j+1)%4
            f.append((a,b,(b+4)%64,(a+4)%64))
    emit(v,f,brass)
    drum(26,4,1.36,3.8,1.85,patina,10,2.57)
    drum(26,4,3.14,.47,5.3,brass,5,.25)
    drum(26,4,8.34,.73,1.21,strip,8,1.72)
    drum(26,4,9.53,1.72,1.41,champagne,8,.47)


def pm21_stolik(x,y):
    # Markiza z szerokim, dwubarwnym rondem.
    drum(x,y,.76,.19,4.2,patina,4)
    drum(x,y,1.44,1.19,.18,bone,7)
    drum(x,y,4.26,3.15,.22,brass,8)
    drum(x,y,4.41,3.14,1.17,porcelain,8,.41)
    for s in (-1,1):
        block(x+s*1.78,y,.8,.67,2.41,.56,patina)


def pm21_kawiarnia(daleko):
    pm21_plac(1,daleko)
    if daleko:
        drum(-16,-7,.6,27.7,8.4,witryna_placu,7,sy=.59)
        drum(-23,-8,8.7,17,7.8,witryna_placu,6,sy=.73)
        drum(-23,-8,16.3,19,1.67,brass,5,sy=.8)
        drum(26,4,.54,20,1.03,water,5,sy=.69)
    else:
        # Dwa przesunięte względem siebie piętra, wspólne podcienie.
        for x,y,z,rx,ry,h,m in (
            (-16,-7,.68,26,14.4,7.4,witryna_placu),(-16,-7,7.47,28,16,1.13,champagne),
            (-16,-7,8.5,26.8,14.98,.44,foliage),(-23,-8,8.42,16.6,12.41,7.86,witryna_placu),
            (-23,-8,15.77,18.42,13.8,1.05,brass),(-23,-8,16.8,17.1,12.7,.76,porcelain),
            (-23,-8,17.48,15.97,11.76,.36,lawn)):
            pm21_elipsa(x,y,z,rx,ry,h,m,14)
        for j in range(9):
            a = (j+.5)*pi/9
            x,y = -16+25.61*cos(a),-7+14.28*sin(a)
            block(x,y,.76,.52,.67,6.99,patina)
            if j%2:
                block(x,y+.34,1.62,.32,.22,4.97,soft)
        pm21_elipsa(-16,10,.72,18.02,6.06,.28,champagne,12)
        for x in (-27,-16,-5):
            pm21_stolik(x,11.1)
        pm21_elipsa(26,4,.61,20,12.4,.74,brass,14,-.25)
        pm21_elipsa(26,4,1.27,19.18,11.57,.22,water,14,-.25)
        pm21_orbita()
        for x,y in ((9,16),(41,12),(15,-8)):
            pm21_lampa(x,y)
    pm21_rabata(-44,4,10,4.72,1.28,[(-5,0,10.6),(4,0,12.1)],15,daleko)
    pm21_rabata(-15,20,18.6,4.8,.06,[(-11,0,9.2),(1,0,13.7),(12,0,10.8)],16,daleko)
    pm21_rabata(25,-15,17,5.51,.01,[(-10,-2.3,12.9),(-2,.4,16),(10,0,11.2)],17,daleko)


def pm21_muszla(daleko):
    pm21_plac(2,daleko)
    # Płaty czaszy otwierają się w stronę widowni. W środkowym przęśle
    # największy wysięg i wysokość, na krańcach czasza schodzi w dół.
    def punkt(x,y,z):
        t = (x/28)**2
        return (x,-23+(y+23)*(1-.24*t),.63 if z<1.5 else 1.2+(z-1.2)*(1-.53*t))

    def pasmo(xs,p,m):
        pm21_wyciagnij([[punkt(x,y,z) for y,z in p] for x in xs],m)

    if daleko:
        pasmo((-27,-16,0,16,27),[(-23.5,.73),(-20.7,.73),(-17.2,11.3),
                                 (3.3,25.64),(-12,23.2)],champagne)
        drum(0,-10,.54,29,1.8,patina,6,sy=.56)
        pm21_elipsa(0,12,.53,31,9.4,2.98,bone,6)
    else:
        pm21_elipsa(0,-10,.62,29,14.4,1.23,brass,16)
        pm21_elipsa(0,-10,1.7,28,13.64,.52,patina,16)
        xs = [-27.5+i*5.5 for i in range(11)]
        pelny = [(-23.5,1.17),(-21.7,1.17),(-19.1,11.1),(-10,19.3),
                 (3,24.3),(2.99,26.17),(-10.6,22.46),(-21.37,12.3)]
        pasmo(xs,pelny,porcelain)
        # Spiżowy spód i ukośne żebra pod kulisami.
        pasmo(xs,[(-22,1.32),(-21,1.32),(-18.5,10.88),(-9.7,18.76),
                  (2.12,23.24),(2.1,24.51),(-10.3,19.54),(-19.31,11.38)],patina)
        pasmo(xs,[(2,23.72),(3.3,23.72),(3.3,24.66),(2,24.66)],strip)
        for i in range(7):
            x = (i-3)*8.48
            pasmo((x-.33,x+.33),[(y+.57,z+.06) for y,z in pelny],brass)
        # Widownia składa się z dwóch rozchodzących się wachlarzy.
        for j in range(4):
            r = 19+j*3.93
            h = 1.34+.67*j
            for s in (-1,1):
                rzedy = []
                for i in range(7):
                    a = s*(.089+.154*(i if s>0 else 6-i))
                    rzedy.append([(q*sin(a),-7+.82*q*cos(a),z) for q,z in
                                  ((r,.77),(r+3.46,.77),(r+3.46,h),(r,h))])
                pm21_wyciagnij(rzedy,champagne if j%2 else bone)
        # Cztery stopnie na poziom widowni prowadzą w dół od ulicy do sceny.
        poczatek,koniec = -7+.82*19,-7+.82*34.25
        bieg = [(poczatek,.71),(koniec,.71)]
        for i in range(16,0,-1):
            z = .84+i*(3.35-.84)/16
            for j in (i,i-1):
                bieg.append((poczatek+(koniec-poczatek)*j/16,z))
        pm21_wyciagnij([[(x,y,z) for y,z in bieg] for x in (-1.64,1.64)],brass,schody=True)
        for s in (-1,1):
            pm21_lampa(s*23,15)
            pm21_lampa(s*29,-6)
    for s in (-1,1):
        pm21_rabata(s*39.4,.1,17.2,8.4,pi/2+s*.149,
                    [(-11,-1,12),(-3,2,16.1),(5,-1,11.3),(10,2,12.5)],19+s,daleko)


def zestaw_pawilonow_tn():
    for nr,(kod,nazwa,model) in enumerate((
        ('atrium','Ogród miejski',pm21_ogrod),
        ('sadzawka','Kawiarnia przy wodzie',pm21_kawiarnia),
        ('muszla','Amfiteatr',pm21_muszla)
    )):
        for daleko in (False,True):
            station('Pawilon-%d%s' % (nr,'-LOD' if daleko else ''),nazwa)
            model(daleko)
            section('Terra Nova / '+nazwa,kod,'zabudowa')
