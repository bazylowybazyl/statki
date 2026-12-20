"""Pancernik Marsa. Boczne gondole o klinowym przekroju i ich przęsła."""

from math import cos, sin, tau

from stocznia import (belka, box, bryla, cyl, grupa, kratka, luk, panel, plyta,
                      sekcje, szczelina, wyciagnij)


DZIAL = '06 • Gondole'
OS = 449


def _gora(y):
    return 117 - (y-355)*86/257


def _dol(y):
    return -115 + (y-355)*52/257


def _przod(y):
    return 635 - (y-355)*.206


def _rufa(y):
    return 95 + (y-355)*.274


def _poloz(od, wysokosc, zwrot):
    # Połać jest płaszczyzną. Przenosimy wraz z blachami wszystkie okucia.
    czesci = sekcje[-1][-1]
    for i in range(od, len(czesci)):
        vs, fs, mat, b = czesci[i]
        czesci[i] = [(x,y,wysokosc(y)+zwrot*z) for x,y,z in vs],fs,mat,b


def _blacha(p,mat='szary',h=1.6):
    plyta(p,-1.15,.42,'stal',.19)
    # Zawężenie odsłania cienki, ciemny szew wokół panelu.
    from pancerz import zmniejsz
    plyta(zmniejsz(p,.63),-.24,h,mat,.47)


def _szew(p,h=1.64,m='tytan',d=.91):
    for a,b in zip(p,p[1:]):
        szczelina((*a,h),(*b,h),d,m)


def _zamek(x,y,h):
    box(x,y,h+.12,7,9,1.22,'tytan',.28,1.05)
    box(x,y,h+.85,4,5,1.04,'grafit',.14,.6)
    box(x,y,h+1.49,2.4,2.6,.6,'nikiel',.15)


def _pokrywa(burta):
    grupa(DZIAL,'Pokrywa gondoli • '+burta)
    # Wcięcie ponad boczną obejmą prowadzi przez wszystkie warstwy pokrywy.
    p = [(95,355),(635,355),(_przod(612),612),(503,612),(503,562),
         (498,557),(434,557),(429,562),(429,612),(_rufa(612),612)]
    plyta(p,-13.6,-5.5,'grafit',1)
    plyta(p,-9,0,'szary',.84)
    _blacha([(124,379),(251,379),(251,462),(147,462)],'szary')
    _blacha([(147,464),(251,464),(251,540),(168,540)],'pancerz')
    _blacha([(169,542),(251,542),(251,606),(186,606)],'szary')
    _blacha([(255,378),(360,378),(360,520),(255,520)],'szary',2.4)
    _blacha([(255,522),(360,522),(360,595),(255,595)],'pancerz',2.4)
    _blacha([(362,378),(488,378),(488,437),(362,437)],'szary',2.4)
    _blacha([(362,439),(488,439),(488,552),(426,552),(426,595),
             (362,595)],'szary',2.4)
    _blacha([(497,379),(616,379),(_przod(445)-14,445),(497,445)],'szary')
    _blacha([(497,447),(_przod(447)-14,447),(_przod(536)-14,536),
             (497,536)],'pancerz')
    _blacha([(510,538),(_przod(538)-14,538),(_przod(594)-14,594),
             (510,594)],'szary')
    # Tarcza pośrodku ma cienki, wystający rant. Po obu stronach widać
    # szczelinę montażową i gniazda śrub.
    _szew([(254,606),(254,376),(491,376),(491,554)],.78,'ciemny',2.1)
    _szew([(419,597),(419,599),(253,599)],.65,'tytan',2)
    _szew([(502,377),(618,377),(592,493)],.48,'stal',1.22)
    _szew([(172,380),(172,462),(172,479),(202,508),(202,540)])
    _szew([(277,381),(277,441),(352,441)],2.5)
    _szew([(379,421),(379,502),(398,502),(398,593)],2.5)
    _szew([(511,449),(511,533),(562,533),(581,450)])
    _szew([(527,540),(527,578),(558,578)])
    for y in (364,369):
        box(144,y,.51,33,2.7,1.8,'tytan',.34)
    panel(217,411,1.6,26,34,'jasny',2.9,1.7)
    box(217,417,4.6,17,3.8,1.05,'tytan',.28)
    for y in (398,424):
        box(217,y,4.5,20,2.4,1.68,'pancerz',.29)
    box(308,418,5.2,46,34,8.5,'stal',1.1,3)
    box(308,418,10,43,31,4.6,'tytan',.65,2.8)
    kratka(308,418,12.3,36,23,6)
    box(452,469,4.7,22,76,6.1,'tytan',.66,2.7)
    box(452,473,8,15,62,4.4,'grafit',.72,1.7)
    box(452,478,10.3,10,50,2.3,'pancerz',.53,1.4)
    for y in (449,460):
        box(452,y,11.3,17,5,3.4,'nikiel',.5)
    for x,y,h in ((272,580,2.4),(407,580,2.4),(274,474,2.4),
                  (244,522,1.6),(505,448,1.6),(554,539,1.6)):
        _zamek(x,y,h)
    for x in (267,404):
        cyl(x,580,4.8,4,6.8,'tytan',10,b=.27)
        cyl(x,580,8.5,2.8,1.64,'nikiel',8,b=.15)
    box(459,365,.9,45,5.8,3.1,'grafit',.36,1)
    box(460,365,2.63,38,2.4,1.09,'czerwien',.2)
    box(474,365,3.1,6.1,2.6,1.22,'led',.17)
    for a,w in ((273,7),(284,2.2)):
        plyta([(a,524),(a+w,524),(a+w+12,571),(a+12,571)],1.9,2.91,'czerwien',.12)
    _poloz(0,_gora,1)


def _spod(burta):
    grupa(DZIAL,'Spód gondoli • '+burta)
    p = [(95,355),(635,355),(_przod(612),612),(_rufa(612),612)]
    plyta(p,-15,-6,'grafit',1.24)
    plyta(p,-7.2,0,'pancerz',1.05)
    for p in ([(116,366),(286,366),(246,498),(152,498)],
              [(288,366),(433,366),(433,498),(248,498)],
              [(435,366),(615,366),(587,498),(435,498)],
              [(153,500),(344,500),(344,600),(180,600)],
              [(346,500),(488,500),(519,600),(346,600)],
              [(490,500),(586,500),(566,600),(521,600)]):
        _blacha(p)
    for x in (198,354,440):
        luk(x,539,1.6,51,43,'pancerz')
    box(347,434,3,111,86,6,'tytan',.57,6)
    kratka(347,434,6,104,79,9)
    for y in (393,452):
        panel(514,y,1.6,113,51,'pancerz',2.8,5)
        for i in range(2):
            yy = y-9+18*i
            belka((472,yy,7),(556,yy,7),4.3,'stal',12)
            for x in (475,552):
                cyl(x,yy,7,5.65,6,'tytan',12,'X')
    _szew([(165,392),(196,392),(195,471),(244,471)])
    _szew([(252,523),(252,579),(293,579)])
    for x in (542,551,560):
        box(x,527,1.85,4,17,1.2,'czerwien',.16)
    _poloz(0,_dol,-1)


def _komora(burta):
    grupa(DZIAL,'Komora silnika • '+burta)
    p = [(175,374),(526,374),(521,577),(206,577),(175,526)]
    wyciagnij([(x,y,_dol(y)+11) for x,y in p],
              [(x,y,_gora(y)-10) for x,y in p],'wnetrze',1.92)
    # Pionowe grodzie wewnętrzne, w tym wysunięty policzek wlotu.
    p = [(107,355),(635,355),(_przod(370),370),(112,370)]
    wyciagnij([(x,y,_dol(y)+18) for x,y in p],
              [(x,y,_gora(y)-11) for x,y in p],'ciemny',1.44)
    for z in (-96,91):
        box(366,360,z,502,13,16,'szary',1.14,3)
    for x in (165,344,532):
        box(x,361,-3,14,31,184,'stal',1.1,3)
        box(x,347,-2,9,10,149,'tytan',.77,2)
    for z in (-77,71):
        belka((171,350,z),(532,350,z),5,'tytan',12)
    # Przy samej burcie blachy zachodzą na krawędź pokrywy i dna.
    for a,b in ((165,246),(248,428),(504,582)):
        x = (a+b)/2
        w = b-a
        box(x,601,12,w,22,36,'szary',1.25,1)
        box(x,601,-47,w,22,31,'pancerz',1.13,1)
        box(x,591,-17,w-7,18,37,'grafit',1.13,2)
        for xx in (a+12,b-12):
            for z in (10,-48):
                box(xx,612,z,11,2,10,'tytan',.44,1)
                box(xx,613,z,6,1.7,6,'ciemny',.26)
    for z in (-24,-12):
        belka((192,591,z),(556,591,z),3.7,'stal',10)
    for x in (221,277,402,537):
        box(x,582,-10,13,42,60,'tytan',.85,2)
    # Gniazdo boczne wpuszczone w obrys. W miejscu okrągłego zamka
    # obie krawędzie poszycia mijają się z ciemnym pionowym żebrem.
    box(466,584,-10,68,54,94,'grafit',2,5)
    box(466,582,31,57,38,18,'tytan',1.5,5)
    box(466,594,23,52,21,21,'stal',1.1,3)
    for x in (451,466,481):
        box(x,610.8,21,7,4.2,12,'szew',.57,1)
        box(x,613,23,3,2.4,5,'bialy',.26)
    for y,r,h,m in ((607,34,14,'tytan'),(614,30,7,'grafit'),(617,25,4,'nikiel'),
                    (619,23,4,'stal'),(621,17,4,'wnetrze'),(623,11,3,'grafit')):
        cyl(466,y,-19,r,h,m,28,'Y',.61)
    for i in range(12):
        a = i*tau/12
        cyl(466+28*cos(a),617,-19+28*sin(a),1.6,3,'nikiel',8,'Y',.12)
    for x in (440,492):
        box(x,609,-18,8,10,63,'stal',.67,1)
    box(552,612,14,34,2,3.1,'czerwien',.32)


def _wlot(burta):
    grupa(DZIAL,'Żaluzja wlotu • '+burta)

    def p(d,y,z):
        return (_przod(y)+d,y,z)

    def sufit(y):
        return _gora(y)-32

    def prog(y):
        return _dol(y)+31

    # Zarys od dolnego policzka przy kadłubie do zewnętrznej krawędzi.
    # Długie, opadające czoło jest wsunięte pod oba daszki. Światło
    # pozostaje rzeczywiście otwarte aż do ciemnej grodzi w głębi.
    obrys = [(392,prog(392)+29),(398,prog(398)+13),(413,prog(413)+3),
             (430,prog(430)),(548,prog(548)),(564,prog(564)+4),
             (574,prog(574)+14),(574,sufit(574)-8),(566,sufit(566)),
             (419,sufit(419)),(404,sufit(404)-4),(395,sufit(395)-13)]

    def przekroj(d,a):
        return [p(d,482+(y-482)*a,-5+(z+5)*a) for y,z in obrys]

    def rama(d0,d1,r0,r1,u0,u1,mat,faza):
        n = len(obrys)
        vs = przekroj(d0,r0)+przekroj(d1,r1)+przekroj(d1,u1)+przekroj(d0,u0)
        fs = []
        for i in range(4):
            a,b = i*n,((i+1)%4)*n
            for j in range(n):
                k = (j+1)%n
                fs.append((a+j,a+k,b+k,b+j))
        bryla(vs,fs,mat,faza)

    wyciagnij(przekroj(-137,1.19),przekroj(-64,1.15),'grafit',1.64)
    wyciagnij(przekroj(-67,1),przekroj(-60,.98),'szew',.57)
    rama(-78,-29,1.127,1.077,.87,.92,'wnetrze',1.1)
    rama(-36,-12,1.086,1.047,.908,.913,'ciemny',1.18)
    rama(-67,-10,.912,.95,.774,.91,'stal',.67)
    rama(-19,-8,1.06,1.004,.931,.926,'tytan',.74)
    rama(-11,-7.2,1.005,.982,.938,.943,'srebro',.38)
    for z in (-25,-3,15):
        belka(p(-58,395,z),p(-58,566,z),3.7,'stal',12)
    # Cienkie łopatki otaczają jedną grubą kierownicę o jaśniejszym nosku.
    for y in (423,450,479,506,533,555):
        w = 1.53 if y==479 else 1
        pr = [(-62,y-5*w),(-36,y-6*w),(-19,y-4*w),(-15,y),
              (-18,y+3*w),(-51,y+5*w),(-62,y+5*w)]
        wyciagnij([p(d,v,prog(v)+3) for d,v in pr],
                  [p(d,v,sufit(v)-3) for d,v in pr],
                  'tytan' if y==479 else 'ciemny',.84)
        belka(p(-16,y,prog(y)+7),p(-16,y,sufit(y)-7),w*2.15,'tytan',8)
        if y==479:
            for z in (-26,-16,11,21):
                belka(p(-17,y,z),p(-11,y,z),2.85,'stal',8)
    for y in (381,583):
        for z in (-25,-3,14):
            belka(p(-96,y,z),p(-34,y,z),4,'tytan',10)
    # W otwartej szczelinie między ramą a poszyciem zostają łączniki.
    for y in (422,517,555):
        for z in (_gora(y)-23,_dol(y)+23):
            x = _przod(y)-43
            box(x,y,z,45,14,29,'stal',1.15,3)
            box(x+21,y,z,6,9,20,'tytan',.58,2)
    for i in (0,2,4,6,8,9,10,11):
        y,z = obrys[i]
        y,z = 482+(y-482)*.967, -5+(z+5)*.967
        belka(p(-15,y,z),p(-6.3,y,z),1.52,'stal',8)


def _dysza(burta):
    grupa(DZIAL,'Dysza boczna • '+burta,(42,OS,0))

    def os(a,b,r,mat,r2=None):
        cyl((a+b)*.5,OS,0,r,b-a,mat,40,'X',.42,r2)

    def listek(obrys,azymut,kat,mat,b=.34):
        # Profil X–R zamykany po obu stronach wycinka obwodu.
        n = len(obrys)
        vs = []
        fs = [tuple(reversed(range(n))),tuple(range(3*n,4*n))]
        for i in range(4):
            t = azymut+kat*(i/3-.5)
            vs.extend((x,OS+r*cos(t),r*sin(t)) for x,r in obrys)
            if i:
                for j in range(n):
                    a,bok = (i-1)*n+j,(i-1)*n+(j+1)%n
                    fs.append((a,bok,bok+n,a+n))
        bryla(vs,fs,mat,b)

    os(137,223,56,'grafit',70)
    os(176,189,69,'stal')
    os(174,178,66,'tytan')
    os(128,168,61,'wnetrze')
    os(114,136,65,'ciemny',63)
    os(110,116,65,'tytan')
    os(94,113,60,'grafit')
    os(92,100,61,'stal')
    os(89,96,55,'wnetrze')
    os(86,92,48,'lod')
    os(82,88,41,'dysza')
    os(78,85,24,'lod')
    os(74,80,14,'dysza')
    for j in range(16):
        a = j*tau/16
        listek([(43.5,52),(91,40),(95,59),(43.5,61)],a,.393,'wnetrze',.09)
        listek([(43,51),(86,40),(89,42),(43,55)],a,.364,'stal',.13)
        listek([(43,58),(95,55),(96,60),(86,64),(48,64)],
               a,.375,'grafit' if j%4 else 'ciemny',.52)
        listek([(42,51),(46,50),(46,61),(42,60)],a,.384,'tytan',.22)
        cyl(42.5,OS+56*cos(a),56*sin(a),1.48,2.6,'nikiel',8,'X',.18)
        if j%2==0:
            listek([(115,61),(139,55),(168,59),(166,63),(127,67)],
                   a,.24,'pancerz',.55)
            belka((79,OS+21*cos(a),21*sin(a)),(85,OS+43*cos(a),43*sin(a)),
                  1.19,'stal',8)
            listek([(98,59),(108,59),(108,61),(98,61)],
                   a,.23,'czerwien',.19)
    # Obejma biegnie od pokrywy po dolne poszycie z obu stron komory.
    for y in (378,522):
        box(192,y,-1,53,18,125,'ciemny',1.4,6)
        box(167,y,-4,9,14,89,'tytan',.8,3)
        for z in (-41,36):
            cyl(162,y,z,3.4,5,'nikiel',10,'X')
    for z in (-63,57):
        box(190,449,z,32,144,14,'stal',1.1,3)
    # Osłony zbiorcze za dyszą wypełniają przestrzeń pod skośnym daszkiem.
    for y,x in ((540,166),(558,179)):
        box(x+24,y,-11,48,15,85,'stal',.85,3)
        for z in (-39,-14,10):
            box(x-1,y,z,6,12,17,'tytan',.55,2)


def _przesla(burta):
    grupa(DZIAL,'Zawieszenie gondoli • '+burta)
    for x in (245,464):
        box(x,309,-3,88,157,86,'grafit',2.2,9)
        box(x,309,41,83,147,11,'pancerz',.83,6)
        box(x,309,-48,85,147,14,'ciemny',.85,6)
        panel(x,313,46.5,72,64,'tytan',1.83,6)
        kratka(x,312,48.26,47,38,7)
        for u in (-1,1):
            box(x+u*34,311,48,13,74,7,'szary',.8,2)
            for y in (288,334):
                cyl(x+u*34,y,51.25,3,2.4,'nikiel',10)
            box(x+u*45,312,-2,7,82,73,'tytan',.81,2)
            box(x+u*48,312,-1,5,64,59,'stal',.58,2)
            for z in (-17,0,17):
                belka((x+u*51,274,z),(x+u*51,352,z),4.25,'rdza' if z==0 else 'tytan',10)
            box(x+u*17,314,-55,23,70,6,'pancerz',.92,4)
    # Kanał łączący obie rozpórki. Przez otwory widać dwie wiązki rur.
    for z in (23,-25):
        for y in (291,308,325):
            belka((278,y,z),(431,y,z),6.5,'tytan' if y==308 else 'stal',12)
            for x in (316,388):
                cyl(x,y,z,8.5,7,'grafit',12,'X')
    for x in (316,388):
        box(x,308,0,8,56,66,'ciemny',.72,2)
        box(x,308,33,13,59,5,'pancerz',.58,2)
    for y in (292,300,308,316):
        box(464,y,50.2,12,4,2.6,'stal',.33)


def zbuduj():
    for znak, burta in ((1,'L'),(-1,'P')):
        start = len(sekcje)
        _pokrywa(burta)
        _spod(burta)
        _komora(burta)
        _wlot(burta)
        _dysza(burta)
        _przesla(burta)
        if znak < 0:
            # Lustro wyłącznie w poprzek okrętu, z zachowaniem normalnych.
            for i in range(start,len(sekcje)):
                dzial,nazwa,(x,y,z),czesci = sekcje[i]
                for j,(vs,fs,m,b) in enumerate(czesci):
                    czesci[j] = ([(u,-v,h) for u,v,h in vs],
                                 [tuple(reversed(f)) for f in fs],m,b)
                sekcje[i] = dzial,nazwa,(x,-y,z),czesci
