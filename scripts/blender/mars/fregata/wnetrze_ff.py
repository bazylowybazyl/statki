"""Fregata. Celowniki i dalmierze na dziobie, pancerz i wyposażenie maszynowni."""
from stocznia import grupa, wyciagnij, box, cyl, belka, luk, kratka, panel, prostokat
from kadlub_ff import BURTY, dach, dno, polka, warstwa, zmniejsz


def nos():
    grupa('08 • Awionika','Nos • maskownica')
    def war(x,p):
        return [(x,y,z) for y,z in p]
    def sciana(x,u,p,m):
        wyciagnij(war(x,p),war(u,p),m,.65)
    sciana(1182,1191,[(-45,-20),(-26,-30),(26,-30),(45,-20),(45,19),
                     (25,31),(-25,31),(-45,19)],'grafit')
    sciana(1187,1199,[(-46,9),(46,9),(46,17),(25,31),(-25,31),(-46,17)],'szary')
    sciana(1187,1197,[(-46,-10),(46,-10),(46,-19),(23,-30),(-23,-30),(-46,-19)],'pancerz')
    box(1192,0,0,9,90,20,'szklo',.79,1.8)
    for s,k in BURTY:
        box(1196,44*s,0,8,7,31,'tytan',.74,2)
        for t in (15,32):
            cyl(1196,s*t,0,7,5,'stal',16,'X')
            cyl(1198,s*t,0,5.6,3,'szew',16,'X')
            cyl(1199,s*t,0,3.8,1.9,'lod' if t==15 else 'okno',16,'X')


def rufa():
    grupa('08 • Awionika','Reaktor • komora paliwowa')
    box(179,0,94,105,71,16,'grafit',1.33,9)
    box(181,0,101,99,68,6,'pancerz',1.02,6)
    kratka(180,0,104,89,52,10)
    # Pionowa gródź między dyszami.
    box(119,0,4,22,89,131,'stal',2.4,8)
    box(107,0,3,14,68,112,'ciemny',1.72,4)
    box(103,0,4,8,56,89,'wnetrze',1.34,2)
    for z in range(-32,45,11):
        box(97,0,z,9,54,6,'tytan',.77,1)
    for s,k in BURTY:
        box(101,30*s,3,14,7,92,'pancerz',1.12,2)
        for i in (-1,1):
            box(100,16*s,51*i,7,23,10,'grafit',.73,1)
            for j in (11,16,21):
                box(96,j*s,51*i,3,3,3,'led' if i<0 else 'okno',.27)
        belka((134,39*s,89),(249,39*s,106),4.6,'tytan',12)
        for x in (154,207):
            box(x,39*s,dach(x,39),12,16,13,'pancerz',1.27,3)
    grupa('08 • Awionika','Reaktor • osłony')
    box(290,0,106,108,98,11,'tytan',.98,12)
    panel(290,0,111,102,91,'szary',2.2,12)
    cyl(289,0,114,35,5,'grafit',24)
    cyl(289,0,117,32,5,'tytan',24,r2=30)
    cyl(289,0,120,28,5,'szary',24)
    cyl(289,0,123,22,3,'pancerz',16)
    for s in (-1,1):
        box(289,17*s,124,19,5,4,'tytan',.34,1)
        box(289,17*s,126,11,3,2,'stal',.19)
        for x in (252,325):
            box(x,29*s,114,9,15,4,'ciemny',.53,1.3)
            box(x,29*s,116,6,12,2,'tytan',.39,1)


def oznaczenie(s,k):
    grupa('08 • Awionika','Numer burtowy • '+k)
    def litera(p,m='grafit'):
        warstwa([(876-.91*s*x,s*(91-.89*y)) for x,y in p],dach,-.6,.37,m,.046)
    litera([(-39,-9),(-39,9),(-35,9),(-30,1),(-25,9),(-21,9),(-21,-9),
            (-25,-9),(-25,2),(-29,-4),(-31,-4),(-35,2),(-35,-9)])
    litera([(-17,-2),(-17,1),(-8,1),(-8,-2)])
    litera([(-4,4),(1,9),(5,9),(5,-9),(1,-9),(1,4),(-4,0)])
    litera([(11,9),(15,9),(15,-1),(20,-1),(20,9),(24,9),(24,-1),(27,-1),
            (27,-4),(24,-4),(24,-9),(20,-9),(20,-4),(11,-4)])
    for x in (30,36):
        litera([(x,-9),(x+3,-9),(x+8,9),(x+5,9)],'czerwien')


def detale(s,k):
    grupa('08 • Awionika','Osprzęt burtowy • '+k)
    # Klamry dwóch krótkich pokryw w bocznej ścianie cytadeli.
    for x in (461,521):
        for y in (92,99):
            warstwa(prostokat(x,y*s,6,4,.65),dach,1.9,3.8,'tytan',.24)
    for t in (1,-1):
        z=dach if t==1 else dno
        x,y = 1060,61*s
        warstwa(prostokat(x,y,31,24,4),z,-1*t,2*t,'tytan',.53)
        warstwa(prostokat(x,y,26,19,4),z,1.8*t,4*t,'szary',.53)
        warstwa(prostokat(x,y,22,12,3),z,3.6*t,5*t,'grafit',.38)
        for j in (-1,0,1):
            warstwa(prostokat(x+j*6,y,3.6,6,.22),z,4.6*t,6*t,'led' if t>0 else 'okno',.2)
        x,y=498,s*(128 if t>0 else 100)
        warstwa(prostokat(x,y,71,27,3),z,-1*t,2.4*t,'pancerz',.53)
        warstwa(prostokat(x,y,66,21,2.5),z,1.8*t,3*t,'grafit',.38)
        for j in range(8):
            warstwa(prostokat(x+7.7*(j-3.5),y,4,17,.42),z,2.3*t,5*t,'tytan',.41)
    for x,y,t in ((576,107,1),(650,104,1),(741,99,1),(875,79,-1),(1055,21,-1)):
        z=dach if t==1 else dno
        y*=s
        dx=32 if x==650 else 41
        for w,d,h,m in ((dx,30,1.66,'stal'),(dx-3,27,3.6,'pancerz'),(dx-9,21,4.2,'szary')):
            warstwa(prostokat(x,y,w,d,4),z,t*(h-2.14),t*h,m,.36)
        warstwa(prostokat(x+7,y,3,13,.4),z,t*4,t*5.2,'tytan',.31)
        for j in (-1,1):
            warstwa(prostokat(x-dx*.37,y+7*j,5,5,.3),z,3*t,5*t,'tytan',.31)
    for j in range(4):
        warstwa(prostokat(786+6*j,93*s,3,16,.21),dach,-.71,.69,'stal',.18)
        warstwa(prostokat(783+7*j,81*s,4,23,.32),dno,.69,-2,'tytan',.33)
    for t in (-1,1):
        z=dach if t>0 else dno
        p = [(1088,7*s),(1162,7*s),(1174,18*s),(1165,24*s),(1088,32*s)]
        warstwa(p,z,-1*t,1.1*t,'stal',.42)
        warstwa(zmniejsz(p,1.66),z,.9*t,3*t,'pancerz',.53)
        warstwa(prostokat(1112,17*s,24,4,0),z,t*2.7,t*3.6,'tytan',.2)
    for x in (853,904):
        warstwa(prostokat(x,73*s,8,7,.6),dach,1.7,4,'tytan',.24)
    # Żółtobiałe znaczniki podejścia umieszczone w podcięciu krawędzi.
    for j in range(3):
        warstwa(prostokat(392+6*j,89*s,4,3.7,0),dach,1.5,3.1,'okno',.19)


def zbuduj():
    nos()
    rufa()
    for s,k in BURTY:
        oznaczenie(s,k)
        detale(s,k)
    grupa('08 • Awionika','Kopuła celownika')
    box(884,0,80,81,73,9,'grafit',1.13,11)
    box(885,0,85,76,68,8,'szary',1,11)
    cyl(888,0,89,24,5,'tytan',24)
    cyl(888,0,94,21,7,'grafit',24,r2=16)
    cyl(888,0,99,16,5,'szklo',24,r2=10)
    cyl(888,0,101,10,3,'pancerz',24,r2=7)
    for y in (-23,23):
        for i in range(4):
            box(854+5*i,y,89,3,10,2.43,'tytan',.26)
    grupa('06 • Stępka','Stępka • panele dziobowe')
    for x in (789,880):
        p=prostokat(x,0,73,64,7)
        warstwa(p,dno,2,-3,'tytan',.73)
        warstwa(zmniejsz(p,3),dno,-2,-6,'pancerz',.86)
        for j in range(5):
            warstwa(prostokat(x-19+j*9,0,5,41,1),dno,-5,-9,'stal',.41)
