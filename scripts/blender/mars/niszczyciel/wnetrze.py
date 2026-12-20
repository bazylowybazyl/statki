"""Mosty montażowe, wyrzutnie, osłony oraz prowadnice działa osiowego."""
from mathutils import Vector, Matrix
from stocznia import (sekcje, grupa, box, cyl, belka, kratka,
                     wyciagnij, prostokat)
from pancernik.silniki import _dysza
from kadlub_dd import BURTY, dach, polka, warstwa, dno
from pancernik.pancerz import lokalnie


def naped():
    _dysza(0,0,'osiowa')
    kol,n,_,cz = sekcje[-1]
    lokalnie(0,Matrix.Diagonal((1,1.08,1.08)),Vector((34,0,0)))
    sekcje[-1]=(kol,'Napęd osiowy',(34,0,0),cz)
    grupa(kol,'Osłona reaktora')
    cyl(112,0,0,69,32,'grafit',32,'X',1.22,72)
    cyl(103,0,0,72,8,'tytan',32,'X',.8)
    for s,k in BURTY:
        grupa(kol,'Łączniki '+k)
        for x in (248,440):
            box(x,103*s,-2,83,91,54,'grafit',2.4,14)
            box(x,106*s,15,68,85,32,'ciemny',2,9)
            box(x,107*s,29,53,79,11,'pancerz',1.4,5)
            box(x,107*s,-27,62,81,12,'tytan',1,5)
            for d in (-1,1):
                cyl(x+39*d,106*s,-3,8,90,'stal',16,'Y')
                cyl(x+39*d,106*s,11,4,91,'tytan',12,'Y')


def rufa():
    grupa('03 • Uzbrojenie stałe','Dwa bloki startowe')
    # Podwyższona studnia wyrzutni mieści dwanaście indywidualnych pokryw.
    box(312,0,103,133,126,13,'ciemny',1.68,16)
    box(312,0,109,130,122,7,'pancerz',1.14,15)
    for s,k in BURTY:
        y = 30*s
        box(312,y,112.3,112,54,4,'stal',.86,5)
        box(312,y,114,106,49,3,'szew',.57,3)
        for i in range(3):
            x = 278+34*i
            for j in (-1,1):
                v = y+j*11.8
                box(x,v,116,31.5,21.6,6,'tytan',.74,2)
                box(x,v,119,29,18.3,2,'pancerz',.41,1.8)
                box(x-8,v,120.3,6,11,1.9,'stal',.27,1)
                for d in (-1,1):
                    box(x+10.5,v+4*d,120,4,3.8,1.45,'nikiel',.27)
        for i in range(4):
            box(278+8*i,58*s,112.2,5,2.1,1.22,'rdza',.1)
    box(312,0,113,116,5,5,'pancerz',.47,1)
    grupa('05 • Napęd','Grzbiet • wymiennik')
    box(169,0,91,116,91,14,'grafit',1.36,9)
    box(165,0,97,102,84,7,'tytan',1,5)
    kratka(163,0,100,86,75,10)
    for s,k in BURTY:
        box(167,43*s,98,112,7,9,'pancerz',.67,1)
        for t in (0,1):
            y = s*(46+9*t)
            belka((112,y,90-2*t),(248,y,99-4*t),3.37,'tytan' if t else 'stal',12)
        for x in (132,201):
            box(x,46*s,87+.07*(x-110),11,23,11,'ciemny',1.2,2)
        box(111,s*70,52,15,12,26,'ciemny',.75)
        box(102,s*70,52,5,10,18,'tytan',.52)
        for z in (48,54):
            box(99,s*70,z,3,6,2.7,'okno',.27)
    # Wloty chłodzenia na spodzie za stępką.
    grupa('06 • Dno','Chłodnice rufowe')
    for s,k in BURTY:
        box(198,s*32,-67,135,47,14,'stal',1.34,6)
        box(198,s*32,-73,127,42,6,'tytan',.81,5)
        box(198,s*32,-76,115,34,4,'szew',.44,4)
        for j in range(11):
            box(148+10*j,s*32,-78,5,32,5,'ciemny',.63,1)


def dzialo():
    grupa('03 • Uzbrojenie stałe','Akcelerator')
    # Koryto działa jest otwarte od góry. Dwie szyny wraz z prowadnicą
    # pośrodku biegną do samego czoła kadłuba. Pod nimi znajdują się jarzma.
    box(1317,0,2,562,53,12,'grafit',1.6,6)
    box(1318,0,11,556,45,9,'stal',.72,5)
    box(1315,0,19,558,36,13,'wnetrze',1.44,3)
    box(1319,0,24,556,9,7,'stal',.36,1)
    box(1311,0,28,525,3,3,'szew',.15)
    for s,k in BURTY:
        y = s*13.4
        box(1319,y,30,561,15,22,'stal',.95,2)
        box(1321,y,40,557,13,6,'tytan',.67,2)
        box(1322,y,42.4,549,8,3,'grafit',.35,1)
        box(1321,s*8,43.2,551,2.25,2.6,'nikiel',.16)
        for i in range(7):
            x = 1110+70*i
            box(x,y,44,55,7,3.2,'tytan',.32,1)
            box(x,21*s,37,35,7,44-i*3,'ciemny',.61,2)
            box(x,21*s,58-1.5*i,24,6,3,'pancerz',.25,1)
            box(x,s*6.2,34,47,2.1,5,'rdza',.21)
            box(x-22,s*13,45,7,5,2.2,'nikiel',.27)
            if i not in (0,3,6):
                box(x,21*s,59-1.5*i,13,3,1.5,'led',.15)
    for x,z,w in ((1065,65,41),(1144,61,17),(1316,55,16),(1517,48,13)):
        box(x,0,z-8,w,57,15,'grafit',.93,2)
        box(x,0,z,w-1,53,6,'pancerz',.63,2)
        box(x,0,z+2,w-5,33,3,'tytan',.37,1)
        for s in (-1,1):
            box(x,13*s,z+4,w-7,4.7,2.23,'nikiel',.26)
    # Wylot między klinami. Jego pancerz ma dwa stopnie i ciemną szczelinę.
    grupa('03 • Uzbrojenie stałe','Wylot • przesłona')
    box(1583,0,30,33,53,35,'grafit',1.4,3)
    box(1581,0,47,34,50,5,'tytan',.64,4)
    box(1598,0,30,4,47,30,'stal',.52,1)
    box(1599,0,31,3,26,17,'szew',.32)
    for s,k in BURTY:
        box(1599,18*s,30,3.6,6,24,'tytan',.56)
        box(1600,18*s,32,2.1,3,9,'led',.18)
        box(1582,16*s,49,23,11,4,'pancerz',.57,2)
        for i in range(4):
            box(1574+5*i,16*s,51,2,6,1.8,'stal',.2)


def talerz(x,y,z,r):
    cyl(x,y,z,r,6,'grafit',20)
    cyl(x,y,z+3,r-.6,2.4,'tytan',20)
    cyl(x,y,z+4,r-2,2.5,'szew',20)
    cyl(x,y,z+4,r-4,2.7,'stal',16)
    cyl(x,y,z+5,r-6,2,'wnetrze',16)


def dziob(s,k):
    grupa('08 • Dziób','Pancerz czołowy '+k)
    def oslonka(yz,x0,x1,m,b=.45):
        wyciagnij([(x0,s*y,z) for y,z in yz],[(x1,s*y,z) for y,z in yz],m,b)
    oslonka([(1,-31),(34,-31),(55,-26),(55,18),(37,29),(24,30),(24,-1),(1,-1)],
            1586,1598,'pancerz')
    oslonka([(1,-24),(40,-24),(55,-18),(55,13),(26,16),(26,0),(1,0)],
            1596,1600,'grafit')
    oslonka([(1,-22),(39,-22),(53,-16),(53,-11),(1,-14)],1598.3,1600.5,'tytan')
    oslonka([(24,15),(24,33),(37,33),(59,21),(59,12),(37,15)],1591,1600,'szary')
    box(1597,38*s,1,6,25,24,'stal',.67)
    for z in (-5,6):
        cyl(1598,40*s,z,6,5,'tytan',16,'X')
        cyl(1600,40*s,z,4.6,2,'szew',16,'X')
        cyl(1601,40*s,z,2.2,1.4,'lod' if z>0 else 'okno',12,'X')
    box(1599,12*s,-7,4,19,10,'stal',.72)
    for t in range(3):
        box(1601,(6+5*t)*s,-7,2,2.9,3,'okno',.27)
    box(1597,55*s,0,9,7,44,'pancerz',.53,1.2)
    box(1599,56*s,0,3,7,24,'ciemny',.53)
    # Poprzeczne zaciski i osłony przedniego celownika.
    grupa('08 • Dziób','Światła podejścia '+k)
    for h in (1,-1):
        z = dach if h>0 else dno
        x,y=1516,s*66
        warstwa(prostokat(x,y,45,19,3,-.24*s),z,-.8*h,1.5*h,'stal',.48)
        warstwa(prostokat(x,y,40,15,2,-.24*s),z,1*h,3.8*h,'pancerz',.55)
        warstwa(prostokat(x,y,29,9,1,-.24*s),z,3.5*h,4.2*h,'szew',.12)
        for i in range(-2,3):
            warstwa(prostokat(x+5.25*i,y-1.28*s*i,3.2,4.5,0,-.24*s),z,
                    4*h,4.9*h,'led' if h>0 else 'okno',.12)
    for a,b in ((1292,21),(1396,26),(1428,18)):
        x,y=a,s*(109-(a-1292)*.14)
        warstwa(prostokat(x,y,b,16,2,-.14*s),dach,-1,1,'stal',.38)
        for i in range(-2,3):
            warstwa(prostokat(x+b*i*.184,y-b*i*.026*s,b*.096,12,.3,-.14*s),
                    dach,.5,2.3,'tytan',.29)
    # Baterie silniczków korekcyjnych po obu stronach klina.
    x,y=1341,83*s
    grupa('08 • Dziób','Sterowanie poprzeczne '+k)
    for h in (1,-1):
        z = dach if h>0 else dno
        u=Vector((1,0,z(x+1,y)-z(x,y))).normalized()
        v=Vector((0,1,z(x,y+1)-z(x,y)))
        n=u.cross(v).normalized()*h
        m=Matrix((u,n.cross(u),n)).transposed()
        start = len(sekcje[-1][-1])
        box(0,0,0,65,29,6,'tytan',.73,6)
        box(0,0,3,59,25,5,'szary',.54,5)
        for t in (-1,1):
            talerz(t*14,0,5,10)
        lokalnie(start,m,Vector((x,y,z(x,y))))


def pokrywy(s,k):
    grupa('02 • Poszycie','Płyty serwisowe '+k)
    for x,y,w,d in ((826,125,48,57),(626,118,52,48),(1075,103,44,69)):
        p = prostokat(x,s*y,w,d,5)
        polka(p,dach,'pancerz',2.24)
        warstwa(prostokat(x,s*y,w-10,d-10,4),dach,1.9,3.24,'szary',.41)
        for t in (-1,1):
            warstwa(prostokat(x-w*.4,s*(y+d*.24*t),6,9,1),dach,2,4.6,'tytan',.35)
        warstwa(prostokat(x+w*.29,s*y,3.4,d*.37,.7),dach,2.46,3.82,'stal',.19)
    for x,y in ((573,109),(886,96),(1013,95),(1452,76)):
        for t in range(3):
            warstwa(prostokat(x+4*t,y*s,2.5,11,0),dach,-.6,.53,'tytan',.12)
    # Osłony przewodów przy podstawie działa i wzdłuż nadbudówki.
    for x,y,l in ((819,57,64),(895,86,52),(989,86,53)):
        p=prostokat(x,y*s,l,11,2)
        warstwa(p,dach,-1,2.5,'stal',.48)
        warstwa(prostokat(x,y*s,l-7,7,2),dach,2,5.5,'tytan',.64)
        for t in (-1,1):
            warstwa(prostokat(x+t*(l/2-9),y*s,5,10,1),dach,1.6,6.6,'szary',.42)
    for a in range(6):
        warstwa(prostokat(793+9*a,168*s,5,17,.6),dach,-.66,1.8,'stal',.2)
    # Spód przedniego przedziału ładunkowego.
    x = 1382
    for v,m in ((0,'grafit'),(5,'pancerz'),(12,'tytan'),(15,'szary')):
        o=prostokat(x,23*s,151-2*v,44-1.6*v,6)
        warstwa(o,dno,-v*.39+1,-v*.39-2.7,m,.49)
    for x,y in ((1107,90),(1433,69)):
        warstwa(prostokat(x,s*y,47,24,2),dno,.9,-2.5,'stal',.31)
        for j in range(6):
            warstwa(prostokat(x+7*(j-2.5),s*y,4,19,1),dno,-2,-4.8,'tytan',.29)


def zbuduj():
    naped()
    rufa()
    dzialo()
    for s,k in BURTY:
        dziob(s,k)
        pokrywy(s,k)
