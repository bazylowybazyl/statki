"""Rufowa cytadela, pokład serwisowy i biegnący środkiem rów artyleryjski."""
from math import atan,cos,sin,pi
from mathutils import Matrix,Vector
from stocznia import (grupa,sekcje,box,cyl,belka,plyta,wyciagnij,panel,prostokat,
                     luk,kratka)
from pancerz import BURTY, KAD, SPOD, WR, przekroj, warstwa, lokalnie
from kadlub import lustro


def rufa():
    grupa(KAD,'Rdzeń rufy • łoże napędu')
    box(318,0,31,486,274,222,'grafit',2.2,12)
    box(321,0,141,463,224,14,'tytan',1.8,14)
    # Na rufie widać dwie kolumny radiatorów i grzbiet reaktora.
    box(76,0,31,19,213,200,'wnetrze',2,14)
    for s,k in BURTY:
        box(70,s*92,26,17,26,204,'ciemny',1.2,5)
        for t in (64,-12):
            box(65,s*48,t,13,61,73,'grafit',1.2,3)
            for i in range(-3,4):
                box(58,s*48,t+9*i,8,56,4.7,'tytan',.65,2)
            for i in range(5):
                box(57,s*(34+i*6),t+32,5,3.8,1.8,'led' if t<0 else 'bialy',.22)
        box(67,s*57,-58,17,102,13,'pancerz',1.1,3)
        for j in (20,95):
            cyl(62,s*j,-57,8,12,'tytan',12,'X')
            cyl(56,s*j,-57,5,4,'wnetrze',16,'X')
        for q in (92,104):
            cyl(312,s*q,151,4,451,'stal' if q==92 else 'nikiel',12,'X')
            for x in (132,258,342,489):
                cyl(x,s*q,151,5.5,6,'tytan',12,'X')
    box(69,0,28,21,24,189,'tytan',1,3)
    grupa(KAD,'Pokład reaktora')
    for x,dx,m in ((135,78,'szary'),(238,124,'pancerz'),(355,102,'ciemny'),(476,135,'szary')):
        panel(x,0,148,dx,165,m,4.3,9)
        for s in (-1,1):
            box(x,77*s,152,dx-23,5,4,'tytan',.32)
    for x,r in ((236,34),(478,44)):
        for t,m,z,h in [(1.33,'stal',153,5),(1.24,'pancerz',156,4),(1.06,'szew',158,3),
                         (.96,'tytan',160,4),(.85,'szary',163,4)]:
            cyl(x,0,z,r*t,h,m,48,b=.51)
        for j in range(12):
            a = pi*j/6
            cyl(x+r*1.14*cos(a),r*1.14*sin(a),158.4,1.8,2,'nikiel',8,b=.15)
        if x==236:
            cyl(x,0,165,18,4,'tytan')
            cyl(x,0,167,10,3,'grafit')
            box(x,0,168,12,4,2,'jasny',.2)
    for s,k in BURTY:
        luk(132,s*36,152,57,59,'tytan')
        kratka(132,s*36,156,39,37)
        for y in (16,45):
            # Para zagłębionych kolektorów.
            xy = [(307,152),(307,176),(329,195),(376,195),(404,170),(404,151)]
            for yy,ww,m in [(y,11,'grafit'),(y-5,1.8,'tytan')]:
                wyciagnij([(x,(yy-ww)*s,z) for x,z in xy],[(x,(yy+ww)*s,z) for x,z in xy],m,1)
            for j in range(3):
                box(342+j*11,y*s,195,5,18,3,'stal',.4)
        cyl(361,s*55,169,12,12,'tytan',18,'Y')
        cyl(361,s*61,169,8,4,'wnetrze',18,'Y')
    grupa(SPOD,'Spód rufy • zasuwy')
    plyta(prostokat(324,0,463,210,29),-106,-71,'ciemny',1.8,prostokat(324,0,495,253,26))
    for x,w in ((162,122),(326,193),(491,125)):
        box(x,0,-107,w,195,9,'pancerz',1,10)
        for s,k in BURTY:
            box(x,s*46,-111,w-10,81,6,'szary',.71,7)
            if x!=326:
                for t in range(7):
                    box(x+(t-3)*12,46*s,-114,7,46,5,'grafit',.73,2)
            else:
                for y in (22,66):
                    cyl(x,y*s,-117,4,176,'stal',10,'X')
                for t in (-66,0,66):
                    box(x+t,s*45,-117,9,65,11,'tytan',.8)


def podstawa():
    grupa(KAD,'Bastion pod mostkiem')
    box(672,0,-1,283,520,167,'wnetrze',2,9)
    plyta(prostokat(679,0,269,397,19),-118,-71,'grafit',1.6,prostokat(675,0,302,527,10))
    for x,w in ((605,124),(741,135)):
        box(x,0,-118,w,399,9,'pancerz',1.1,6)
        for s,k in BURTY:
            box(x,125*s,-122,w-18,109,4,'szary',.73,7)
            for j in range(4):
                box(x,145*s+10*j,-124,w*.47,5,3,'grafit',.4)
    box(704,0,-129,236,117,21,'ciemny',1.65,24)
    box(709,0,-138,202,101,15,'pancerz',1.4,18)
    for t in (-1,1):
        box(715,t*24,-146,131,43,4,'tytan',.6,4)
        for j in range(7):
            box(715+(j-3)*16,t*24,-149,11,38,5,'stal',.44,2)
    # Szeroka podstawa opada do ciemnej galerii na burtach.
    dol = [(522,258),(812,264),(967,184),(1094,111)]
    gora = [(541,164),(812,164),(967,131),(1054,83)]
    plyta(lustro(dol),58,166,'pancerz',2.15,lustro(gora))
    plyta(lustro(gora),158,167,'szary',1.2)
    for s,k in BURTY:
        for i,(a,b) in enumerate([(547,615),(617,721),(723,812)]):
            xy = [(a,s*164),(b,s*164),(b,s*258),(a,s*258)]
            def z(x,y):
                return 167-(abs(y)-164)*1.12
            warstwa(xy,z,-9,3,'szary' if i!=1 else 'pancerz',.92)
            p0=len(sekcje[-1][-1])
            luk(0,0,0,b-a-13,95,'pancerz' if i==0 else 'szary')
            box(-7,28*s,4,(b-a)*.32,4,1.5,'czerwien',.2)
            lokalnie(p0,Matrix.Rotation(-s*atan(1.12),3,'X'),Vector(((a+b)/2,s*210,z(0,210)+3)))
        for x in (552,616,722,808):
            belka((x,s*166,166),(x,s*258,63),2.3,'tytan')
        poly = [(812,s*164),(967,s*128),(1085,s*84),(1049,s*55),(876,s*103)]
        warstwa(poly,lambda x,y:166.5,-21,1,'pancerz',.87)
        panel(691,151*s,167,189,19,'tytan',1.5)
    panel(574,0,167,35,142,'pancerz',2)
    grupa(KAD,'Pochylnia • trzon dowodzenia')
    # Wąski wypust z zagłębionym kanałem na czole.
    dol = [(842,168),(1032,156),(1108,105),(1206,85)]
    gora = [(862,132),(1013,119),(1097,78),(1130,78)]
    plyta(lustro(dol),76,165,'ciemny',1.6,lustro(gora))
    plyta(lustro(gora),159,172,'szary',1.15)
    for s,k in BURTY:
        xy=[(919,121*s),(1007,120*s),(1083,86*s),(1130,77*s),
            (1120,66*s),(1060,71*s),(990,94*s),(931,94*s)]
        plyta(xy,166,174,'jasny',.86)
        panel(1040,s*39,172,80,54,'pancerz',1.6)
        for x in (969,977):
            box(x,74*s,172,5,27,3,'tytan',.41)
        box(1011,119*s,153,67,13,14,'grafit',.88,2)
        for t in range(6):
            box(990+t*8,126*s,153,4,3,7,'tytan',.25)
        # Trójkątny policzek na przejściu od stromego pancerza do barku.
        def bok(y):
            return 166-1.08*(y-164)
        def oslonka(p,m,z):
            dol = [(x,s*y,bok(y)-23) for x,y in p]
            wyciagnij(dol,[(x,s*y,bok(y)+z) for x,y in p],m,.85)
        oslonka([(815,162),(971,162),(1029,214),(986,225),(818,263)],'ciemny',2)
        oslonka([(821,166),(938,166),(993,211),(982,220),(822,254)],'pancerz',5)
        oslonka([(843,173),(897,173),(940,205),(850,225)],'szary',8)
        oslonka([(943,166),(969,166),(1017,210),(996,210)],'tytan',5)
        for u in range(3):
            oslonka([(854+u*12,181),(861+u*12,181),(861+u*12,194),(854+u*12,194)],'tytan',10)
        # Zamknięcie policzka biegnie od pokładu aż do górnego rantu kasematy.
        xy=[(921,104),(1097,76),(1157,92),(1079,143),(1011,183),(933,191)]
        gora=[(930,115),(1113,70),(1120,79),(1051,127),(1001,155),(930,159)]
        plyta([(x,y*s) for x,y in xy],90,164,'pancerz',1.25,[(x,y*s) for x,y in gora])
        plyta([(x,y*s) for x,y in gora],161,168.5,'szary',.75)
        box(991,s*149,148,91,15,21,'grafit',1,3)
        box(991,s*156,148,87,6,16,'tytan',.68,1.3)
        box(991,s*159,148,81,4,11,'stal',.66,1)
        for t in range(9):
            box(957+t*6,s*161,148,3,3,7,'szary',.41)
        for t in range(3):
            box(1015+t*5,s*161,148,3,2,2,'led',.15)
        # Szyny na skosie i czołowy zespół przewodów.
        for y in (28,55,72):
            belka((1122,s*y,163),(1200,s*y,82),10 if y!=72 else 8,'grafit',8)
            belka((1127,s*y,168),(1207,s*y,84),5 if y!=72 else 9,'tytan' if y!=72 else 'jasny',8)
        for t in (0,1,2):
            box(1141+t*21,s*28,152-t*22,20,19,15,'stal',.67,4)
    for j in range(6):
        cyl(1136+j*10,0,157-j*10.4,4,110,'tytan',10,'Y')
    luk(1102,0,172,33,105,'szary')


def kanal():
    grupa(KAD,'Rów artyleryjski • podłużnica')
    # Przed ostatnią wręgą rozchodzą się dwie osobne szczęki.
    kraw = [(x,e+3) for x,w,d,h,e in WR[:-1]]+[(2210,86)]
    plyta(lustro(kraw),-71,10,'grafit',2)
    plyta(lustro([(816,118),(1620,118),(1810,99),(2010,95),(2080,89)]),7,53,'wnetrze',1.31)
    box(1099,0,62,556,229,37,'grafit',1,10)
    box(1239,0,80,186,184,12,'pancerz',.93,7)
    for s,k in BURTY:
        for y,m in ((92,'tytan'),(103,'stal')):
            cyl(1384,s*y,75,5.1,453,m,12,'X')
            for x in range(1188,1603,55):
                cyl(x,s*y,75,6.6,5,'nikiel',12,'X')
        for (x,a),(u,b) in zip([(1080,115),(1620,115),(1810,96),(2020,93),(2170,85)],
                                 [(1620,115),(1810,96),(2020,93),(2170,85),(2397,65)]):
            h = przekroj(x)[2]
            j = przekroj(u)[2]
            for z,m in ((-24,'tytan'),(-55,'stal'),(-65,'tytan')):
                belka((x,s*(a-2),h+z),(u,s*(b-2),j+z),4,m,10)
            for t in range(21,u-x,65):
                y = s*(a+(b-a)*t/(u-x))
                box(x+t,y,h-44+(j-h)*t/(u-x),6,11,47,'ciemny',.88,2)
    grupa(KAD,'Podest • bateria centralna')
    box(1352,0,70,181,189,33,'ciemny',1.3,23)
    box(1352,0,87,176,183,12,'tytan',1.4,25)
    box(1352,0,93,167,174,6,'szary',.86,21)
    for s,k in BURTY:
        for x in (1294,1410):
            cyl(x,s*61,96,5,2,'grafit',12)
            cyl(x,s*61,97,2.1,1.5,'nikiel',8)
    grupa(KAD,'Rów artyleryjski • łuki i kasety')
    for x,dx,w,h in ((1538,183,169,73),(1699,126,160,79),(1818,105,154,71),(1945,141,159,61)):
        box(x,0,(h+50)/2,dx,w,h-48,'ciemny',1.45,12)
        panel(x,0,h,dx-7,w-7,'tytan',2.1,9)
        panel(x,0,h+2,dx-17,w-16,'pancerz',2.4,7)
        for s in (-1,1):
            box(x,s*(w/2-12),h+5,dx-25,5,4,'stal',.5)
            for j in (-1,1):
                box(x+j*(dx/2-17),s*(w/2-12),h+7,7,9,5,'nikiel',.53)
        if x==1538:
            for i in range(4):
                box(1470+i*43,0,80,4,156,11,'tytan',.53)
                box(1470+i*43,0,85,2,114,2,'nikiel',.23)
            for t in (-1,1):
                box(x,38*t,78,158,3,3,'stal',.33)
                box(x,63*t,78,158,4,4,'tytan',.48)
                for j in range(8):
                    box(1460+j*21,t*63,80,4,16,5,'grafit',.45)
                    box(1460+j*21,t*63,83,1.8,11,2,'nikiel',.24)
        elif x==1699:
            luk(x,0,h+4,95,111,'szary')
            cyl(x,0,h+10,21,5,'tytan',32)
            cyl(x,0,h+13,17,3,'pancerz',32)
            cyl(x,0,h+15,7,2,'grafit',24)
        elif x==1818:
            for j,(r,m) in enumerate(((47,'stal'),(43,'tytan'),(37,'pancerz'),(29,'grafit'),(22,'tytan'),(16,'szary'))):
                cyl(x,0,h+5+5*j,r,6,m,24,b=.45)
            for j in range(12):
                a=j*pi/6
                cyl(x+39*cos(a),39*sin(a),h+14,2,3,'nikiel',10)
        else:
            for s in (-1,1):
                luk(x,s*35,h+4,119,51,'pancerz')
                kratka(x,s*35,h+8,78,36,9)
    for x in (2060,2138):
        box(x,0,33,86,154,46,'stal',1.4,11)
        box(x,0,57,76,151,5,'grafit',.68,6)
    box(2176,0,11,62,164,9,'ciemny',1,8)
    for j in range(7):
        box(2208,(j-3)*21,-29,11,14,74,'tytan',.84,3)
        box(2214,(j-3)*21,-29,5,8,53,'stal',.42,2)


def zbuduj():
    rufa()
    podstawa()
    kanal()
