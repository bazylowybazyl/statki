"""F-21. Dwa dopalacze, załamane skrzydła delta i rozchylone usterzenie."""
from math import cos, sin, tau
from platowiec import F21, BURTY, KABINA, KADLUB, oszklenie, poszycie, sygnatura, _bryla
from stocznia import (belka, box, cyl, grupa, kratka, luk, panel, plyta,
                      prostokat, szczelina, wyciagnij)

PLAT = '03 • Skrzydła i usterzenie'
UZBROJENIE = '06 • Uzbrojenie'


def _skrzydlo(s,k):
    grupa(PLAT,'Płat '+k)
    # Na zewnątrz płat schodzi ku krawędzi spływu, grubość maleje równomiernie.
    def h(y):
        return 24-y*.078

    def brzeg(y,a,b):
        g = h(y)
        return [(x,s*y,z) for x,z in ((a,-g*.46),(a+15,-g),(b-27,-g),
                                       (b,-g*.26),(b,g*.26),(b-27,g),(a+15,g),(a,g*.46))]
    r = [(49,91,421),(117,99,338),(160,76,281),(212,46,194),(226,49,163)]
    _bryla([brzeg(*w) for w in r],'ciemny',1.22)
    for d in (-1,1):
        def pas(p,mat,od=-2,do=1,b=.39):
            def poziom(t):
                return [(x,y*s,d*(h(y)+t)) for x,y in p]
            wyciagnij(poziom(od),poziom(do),mat,b)
        # Lakier na każdym segmencie przechodzi także pod skrzydłem.
        for nr,((a,u,v),(c,x,z)) in enumerate(zip(r,r[1:])):
            p,q = a+.52,c-.52
            granice = [(u+15,x+15),(u+57,x+57),(294-.79*p,294-.79*q),
                       (324-.79*p,324-.79*q),(331-.79*p,331-.79*q),
                       (337-.79*p,337-.79*q),(v-27,z-27)]
            if nr==3:
                pas([(u+15,p),(v-27,p),(z-27,q),(x+15,q)],'pancerz')
                continue
            for i,((a0,a1),(b0,b1)) in enumerate(zip(granice,granice[1:])):
                ton = ('pancerz','szary','czerwien','jasny','czerwien','szary')[i]
                pas([(a0+.49,p),(b0-.49,p),(b1-.49,q),(a1+.49,q)],ton)
            # Niezależna nakładka krawędzi natarcia.
            for f,g,m in ((0,.77,'jasny'),(.79,.99,'tytan')):
                def linia(y,l):
                    return [(l-27*(1-w),y*s,d*(h(y)*(1-.74*w)+.77)) for w in (f,g)]
                gora = linia(p,v)+linia(q,z)[::-1]
                wyciagnij([(i,j,t-d*3) for i,j,t in gora],gora,m,.33)
        pas([(117,119),(176,119),(171,133),(94,189),(86,189),(94,169)],'tytan',.35,2.1)
        pas([(120,121),(167,121),(165,131),(94,186),(89,186),(98,170)],'pancerz',1.6,3)
        for i in range(3):
            y = 145+i*7
            pas([(104,y),(119,y),(115,y+3),(100,y+3)],'grafit',1.1,3.8)
        pas([(190,124),(191,141),(156,180),(131,180),(165,132)],'stal',.64,1.9)
        pas([(187,126),(188,140),(155,178),(137,178),(166,134)],'szary',1.18,2.69)
        for dx in (152,160,168):
            pas([(dx,157),(dx+3,157),(dx+11,145),(dx+8,145)],'grafit',1,3.5)
        for y in (134,186):
            for x in (318-.79*y,331-.79*y):
                pas([(x,y),(x+10,y),(x+9,y+2),(x-1,y+2)],'stal',0,1.4)
        pas([(271,99),(315,99),(292,116),(257,116)],'grafit',.45,1.72)
        pas([(272,100),(311,100),(291,115),(259,115)],'pancerz',1.45,2.44)
        for i in range(4):
            x = 278+6*i
            pas([(x,103),(x+4,103),(x-5,112),(x-9,112)],'stal',2.21,3.04)
        pas([(261,124),(293,124),(252,155),(235,155)],'tytan',.7,1.64)
        pas([(262,125),(289,125),(251,153),(238,153)],'szary',1.1,2.24)
        for x,y in ((255,145),(271,130)):
            pas([(x,y),(x+5,y),(x+3,y+2),(x-2,y+2)],'nikiel',1.75,2.83)
        pas([(199,183),(207,183),(192,198),(187,198)],'grafit',.5,2.16)
        pas([(197,188),(200,188),(193,195),(190,195)],'bialy',1.88,2.65)
    for x,y in ((105,183),(186,115),(215,133),(153,185),(135,186)):
        cyl(x,s*y,h(y)+.95,1.56,2.3,'tytan',8,b=.15)
        cyl(x,s*y,h(y)+2,1,1.31,'nikiel',6,b=.06)
    grupa(PLAT,'Gondola końcowa '+k)
    w = 215*s
    box(107,w,0,124,23,21,'grafit',1.58,8)
    for d in (-1,1):
        box(113,w,10*d,124,21,6,'szary',.84,5)
        box(86,w,d*13,45,17,2,'pancerz',.53,3)
        box(139,w,d*13,16,20,2,'czerwien',.42,1.67)
        for u in (81,87,93):
            box(u,w,d*14,3,14,1.72,'stal',.18)
    box(61,w+s*11,0,23,5,11,'tytan',.6,2)
    box(60,w+s*13.4,0,15,2,5,'led' if s<0 else 'lod',.4)
    cyl(112,w+s*10,0,4.2,69,'tytan',12,'X')
    cyl(106,w+s*10,0,4.8,25,'grafit',12,'X')
    for x in (83,133):
        cyl(x,w+s*10,0,5.1,5,'nikiel',12,'X')
    grupa(UZBROJENIE,'Działko '+k)
    for a,b,r,m in ((153,182,9,'stal'),(175,189,7,'grafit'),(185,221,4.5,'tytan'),
                    (205,210,5,'stal'),(220,237,5.8,'grafit'),(234,239,6,'tytan'),
                    (237,240,3.9,'szew')):
        cyl((a+b)*.5,w,0,r,b-a,m,12,'X',.28)


def _ogon(s,k):
    grupa(PLAT,'Statecznik '+k)
    def obrys(z,t):
        return s*(63+.582*z+t)
    def pletwa(p,w,t,mat,b):
        wyciagnij([(x,obrys(z,w),z) for x,z in p],[(x,obrys(z,t),z) for x,z in p],mat,b)
    pletwa([(85,9),(210,9),(84,102),(46,102)],-5,5,'pancerz',.91)
    pletwa([(49,95),(94,95),(72,113),(41,113)],-5.21,5.21,'czerwien',.78)
    pletwa([(51,89),(101,89),(98,92),(50,92)],-5.12,5.12,'czerwien',.38)
    for d in (-1,1):
        pletwa([(81,25),(181,25),(99,86),(55,86)],4*d,6*d,'szary',.51)
        pletwa([(84,31),(104,31),(78,82),(60,82)],5*d,6.87*d,'grafit',.31)
        pletwa([(85,35),(98,35),(77,79),(64,79)],6*d,7.77*d,'pancerz',.36)
        pletwa([(111,31),(160,31),(119,61),(99,61)],5.65*d,7*d,'tytan',.39)
        pletwa([(113,34),(152,34),(118,58),(103,58)],6*d,8*d,'szary',.32)
        pletwa([(136,37),(145,37),(120,53),(111,53)],7*d,8.52*d,'czerwien',.18)
    box(144,75*s,22,121,26,19,'grafit',1.1,9)
    box(134,81*s,28,101,21,10,'pancerz',.72,6)
    belka((91,94*s,21),(174,94*s,21),4.6,'tytan')
    for x in (105,164):
        cyl(x,94*s,21,5.65,7,'stal',10,'X')
    box(78,83*s,21,27,15,7,'szary',.84,3)
    box(68,86*s,23,10,7,5,'led',.35)


def _rakieta(i,s):
    nr = i+1+(4 if s>0 else 0)
    x,y,z = 235-26*i,s*(111+i*24),-37+i*1.6
    grupa(UZBROJENIE,f'Pylon {nr}')
    box(x,y,-17,65,11,21,'pancerz',.68,4)
    box(x,y,z+9,82,13,7,'grafit',.68,4)
    for u in (-26,26):
        box(x+u,y,z+8,8,15,9,'tytan',.67,1.48)
    grupa(UZBROJENIE,f'Rakieta {nr}',(x,y,z))
    for a,b,r,t,m in ((-51,34,6.6,6.6,'jasny'),(33,41,6.9,6.9,'czerwien'),
                      (40,57,6.7,2.3,'szary'),(56,60,2.7,.98,'szklo'),
                      (-46,-29,7,7,'tytan'),(-55,-49,5,7,'stal'),(-56,-54,4,4,'szew')):
        cyl(x+(a+b)*.5,y,z,r,b-a,m,12,'X',.18,t)
    for j in range(4):
        a = tau*(j+.5)/4
        def fin(d):
            return [(x+u,y+r*cos(a)-d*sin(a),z+r*sin(a)+d*cos(a))
                    for u,r in ((-51,5),(-31,5),(-45,12),(-53,12))]
        wyciagnij(fin(-.8),fin(.8),'pancerz',.23)


def _pilot():
    grupa(KABINA,'Kabina • kil')
    def profil(x,w,z):
        return [(x,y,h) for y,h in ((-w,6),(w,6),(w,z-8),(w-8,z),(8-w,z),(-w,z-8))]
    _bryla([profil(*p) for p in ((207,24,51),(278,40,59),(329,43,48),
                                  (427,35,30),(468,23,20))],'pancerz',.91)
    oszklenie(((235,18,49,52,15,55),(288,32,49,64,19,78),(329,37,43,69,21,83),
               (383,35,34,61,19,74),(428,28,26,42,16,52),(466,18,19,21,12,24)),
              (1,3,5),1.85)
    plyta(prostokat(251,0,79,63,12),42,74,'szary',1.1,prostokat(278,0,32,45,5))
    for x in (273,279,285):
        box(x,0,74,3.4,29,1.6,'tytan',.24,.7)
    for s,k in BURTY:
        grupa(KABINA,'Rama • '+k)
        belka((220,s*20,50),(283,s*25,71),1.7,'tytan',8)
        belka((260,s*25,59),(281,s*29,68),1.33,'czerwien',8)
        for j in range(3):
            cyl(306+8*j,s*43,39-j,1.78,4,'bialy',8,b=.14)
        # Wpuszczony w bark układ chłodzenia. Zewnętrzny brzeg opada razem z pancerzem.
        def obrys(x,y,z):
            return [(x,s*(y+u),z+h) for u,h in ((-9,-10),(21,-24),(19,-5),(3,4),(-9,3))]
        wyciagnij(obrys(212,63,41),obrys(293,60,35),'pancerz',.77)
        wyciagnij(obrys(288,60,35),obrys(295,60,35),'grafit',.45)
        for y in range(55,74,4):
            belka((295,s*y,23),(295,s*y,36-max(0,y-63)*.52),1.2,'tytan',6)
        for j in range(4):
            a = 228+j*10
            belka((a,s*56,43-j*.76),(a,s*70,41-j*.76),1.52,'stal',7)
        belka((228,81*s,30),(266,78*s,27),1.6,'tytan',8)
        belka((233,82*s,30),(249,81*s,29),.72,'led',8)
        # Skosy przednich powierzchni sterowych.
        plan = [(329,55),(361,97),(384,97),(449,37),(440,29)]
        plyta([(x,s*y) for x,y in plan],-3,5,'tytan',.73,
              [(s1,s*s2) for s1,s2 in ((331,55),(364,94),(383,94),(446,37),(440,30))])
        for z in (-3,5):
            plyta([(x,s*y) for x,y in ((345,62),(366,91),(381,91),(429,47))],
                  z-1,z+1,'szary',.38)
            plyta([(x,s*y) for x,y in ((358,81),(366,92),(382,92),(394,81))],
                  z-1.42,z+1.42,'czerwien',.21)


def mysliwiec():
    poszycie(F21,(7,9))
    _pilot()
    for s,k in BURTY:
        _skrzydlo(s,k)
        _ogon(s,k)
        for i in range(4):
            _rakieta(i,s)
    grupa(KADLUB,'Kręgosłup')
    box(92,0,0,81,35,61,'grafit',1.42,8)
    for z in range(-19,25,8):
        box(52,0,z,9,26,4,'led' if z==5 else 'tytan',.6,1)
    panel(119,0,47,63,56,'grafit',1.1,5)
    kratka(120,0,47.87,51,41)
    panel(183,0,47.48,58,46,'szary',1.47,6)
    sygnatura('F-21',183,0,48.95,1.21)
    for s,k in BURTY:
        luk(153,43*s,47.52,51,32,'pancerz')
        kratka(201,42*s,47.5,31,21)
        box(237,s*43,46,29,17,6,'grafit',.71,2)
        for x in (229,237,245):
            box(x,43*s,49,5,15,3,'tytan',.53)
        box(186,s*29,-43,111,39,4,'pancerz',.67,9)
        box(181,s*29,-45,72,30,3,'tytan',.61,4)
        for x in range(155,215,8):
            box(x,s*29,-47,4,24,3,'grafit',.25)
    box(265,0,-43,84,37,6,'grafit',1.16,7)
    box(267,0,-46,71,30,6,'szary',.51,5)
    for x in (266,278):
        box(x,0,-49,5,30,2,'czerwien',.26)
    for x,w,z in ((331,73,-36),(402,58,-32),(451,42,-26)):
        box(x,0,z,45,w,7,'grafit',1.27,5)
        box(x,0,z-3,42,w-4,4,'pancerz',.64,4)
        for v in (-1,1):
            box(x,v*(w/2-9),z-5,21,5,2,'tytan',.33,1.2)
    cyl(398,0,-39,18,8,'stal',12,b=.59,r2=19)
    cyl(398,0,-44,14,6,'grafit',12,b=.61)
    cyl(398,0,-47,9,3,'szklo',12)
    cyl(398,0,-49,5,2,'lod',12)
