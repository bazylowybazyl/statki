"""Mars. Obrys i wysokości odtworzone z ukośnego rzutu na pokład."""
from math import sqrt
from random import Random
from stocznia import (grupa, box, plyta, cyl, belka, szczelina, panel, luk,
                      kratka, wyciagnij)

RDZEN = '01  Kadłub'
RUFA = '02  Podzespoły rufy'
SRODEK = '03  Pokład główny'
PRZOD = '04  Dziobowa grupa pancerna'
KIL = '05  Stępka'
boki = [(-1, 'P'), (1, 'L')]
los = Random(606)
tony = ('pancerz','szary','szary','szary','jasny')
# Punkty załamania pancerza burtowego (x, półszerokość).
LINIA = [(560,229), (665,269), (1000,269), (1140,354), (1640,354),
         (1780,267), (1930,267), (2120,231), (2208,231), (2390,189)]


def lustro(linia):
    return [(x,-y) for x,y in linia] + list(reversed(linia))


def obrys(d=0):
    return lustro([(x,y-d) for x,y in LINIA])


def spoina(punkty,z,w=1.5,mat='grafit'):
    for (x,y),(xx,yy) in zip(punkty, punkty[1:]):
        szczelina((x,y,z),(xx,yy,z),w,mat)


def plytki(p, z, mat=None, h=1.6, rant=.94):
    x = sum(x for x,y in p)/len(p)
    y = sum(y for x,y in p)/len(p)
    def skroc(a,b):
        return min(abs(a-b)*.2,rant)*(1 if a>b else -1)
    q = [(u+skroc(x,u),v+skroc(y,v)) for u,v in p]
    plyta(q,z-.55,z+h,mat or los.choice(tony),.48)


def rzad(x0,x1,y0,y1,t0,t1,z,s,podzial,mat=None):
    # Podział łamanego pasa poszycia wzdłuż zwężającej się burty.
    def p(x,t):
        f = (x-x0)/(x1-x0)
        return x, s*((1-t)*(y0*(1-f)+y1*f)+t*(t0*(1-f)+t1*f))
    for a,b in zip([x0]+podzial,podzial+[x1]):
        plytki([p(a,0),p(b,0),p(b,1),p(a,1)],z,mat,los.uniform(1,1.9))


def lancuch(x,y,z,n,odstep,mat='bialy',szer=2.7):
    box(x,y,z,odstep*n+3,4,1.5,'grafit',.22)
    for i in range(n):
        box(x+odstep*(i-(n-1)/2),y,z+1,szer,2,.8,mat,.15)


def burty():
    grupa(RDZEN,'Cytadela ciśnieniowa')
    plyta(obrys(39),-118,-83,'stal',2.8,obrys(19))
    plyta(obrys(19),-84,-19,'wnetrze',1.8)
    plyta(obrys(14),-25,-8,'tytan',1.6,obrys(2))
    plyta(obrys(1),-13,-3,'ciemny',1.4)
    plyta(obrys(0),-105,-94,'pancerz',1.6)
    plyta(obrys(0),-94,-90,'ciemny',.6,obrys(9))
    for s,k in boki:
        for i,((x,y),(u,v)) in enumerate(zip(LINIA, LINIA[1:])):
            grupa(PRZOD if i>=5 else RDZEN, 'Galeria burtowa '+k+str(i+1))
            L = sqrt((x-u)**2+(y-v)**2)
            def p(t,d,h):
                return (x+t/L*(u-x), s*(y+t/L*(v-y)+d), h)
            def pas(a,b,d0,d1,z0,z1,m,f=.42):
                dol = [p(a,d0,z0),p(a,d1,z0),p(b,d1,z0),p(b,d0,z0)]
                wyciagnij(dol, [(x,y,z1) for x,y,z in dol], m, f)
            pas(.4,L-.4,-21,-5,-89,-80,'stal')
            pas(.4,L-.4,-18,-2,-85,-82,'nikiel')
            pas(1,L-1,-21,-5,-33,-29,'tytan')
            for j in range(3):
                belka(p(.1,-12,-50-8*j),p(L-.1,-12,-50-8*j),3,
                      ('stal','tytan','grafit')[j],10)
            n = max(1, round(L/86))
            for j in range(n):
                a, b = L*j/n, L*(j+1)/n
                pas(a+1,a+9,-21,-4,-89,-22,'tytan',1)
                pas(a+2,a+7,-7,0,-80,-30,'stal')
                pas(a+10,b-1,-12,1,-101,-95,'szary')
                if (i+j)%3 == 1:
                    for m in range(3):
                        pas(a+14+8*m,a+18+8*m,-19,-6,-73,-36,'grafit')
                    for m in range(2):
                        belka(p(a+12,-4,-49-12*m),p(b-3,-4,-49-12*m),2.3,'nikiel',10)
                    continue
                pas(a+12,b-3,-17,-4,-76,-35,'ciemny',1.7)
                pas(a+15,b-7,-6,-2,-73,-40,'grafit',.6)
                if (i+j)%3 == 2:
                    pas(a+16,b-9,-3,-1,-64,-41,'stal',.4)
                    pas(a+18,b-15,-2,.1,-57,-44,'tytan',.65)
                    pas(a+17,a+24,-4,1,-65,-46,'pancerz')
                    for t in [b-21, b-25, b-29]:
                        pas(t,t+1.9,-1,1,-56,-49,'grafit',.12)
                    pas(a+23,b-19,-3,-.6,-62,-60,'nikiel')
                else:
                    pas(a+18,a+42,-3,1,-66,-42,'stal')
                    for z in range(-62,-42,5):
                        pas(a+20,a+41,0,2,z,z+2,'tytan',.24)
                    for t in (a+47,b-14):
                        pas(t,t+3,-5,1,-71,-38,'tytan')
                    for h in [-48,-58]:
                        belka(p(a+43,-1,h),p(b-8,-1,h),1.69,'nikiel',8)
                        belka(p(a+51,-1,h),p(a+58,-1,h),3.35,'stal',10)
                for t in (a+16, b-9):
                    pas(t,t+3,-4,.8,-43,-40,'nikiel',.27)
                if j%2==0:
                    for m in range(4):
                        pas(b-13-5*m,b-10-5*m,-3,0,-70,-68,'led' if i in (1,3,7) else 'bialy',0)
            if L>175:
                pas(L*.6,L*.76,-6,1,-86,-81,'grafit')
                pas(L*.62,L*.74,.5,1.6,-85,-83.3,'led',0)


def zacisk(x,y,z,s,dl=120):
    # Łapa spinająca górną i dolną listwę pancerza.
    box(x,s*(y-dl*.48),z-2,49,dl,13,'ciemny',1.4,5)
    box(x,s*(y-dl*.48),z+2,46,dl-2,11,'pancerz',1.2,4)
    panel(x,s*(y-dl*.66),z+7.5,36,dl*.49,'szary',1.7,4)
    for a in [-1,1]:
        t = x+a*12
        box(t,s*(y-16),z+4,20,60,13,'jasny',1.1,3)
        box(t,s*(y+6),z-10,20,16,30,'ciemny',1.2,2)
        box(t,s*(y+10),z-8,16,11,29,'pancerz',.9,1)
        box(t,s*(y+6),-101,20,17,28,'stal',1.3,1)
        box(t,s*(y-20),-111,21,62,13,'pancerz',.8,1)
        box(t,s*(y+14),-101,14,4,23,'tytan',.8)
        box(t,s*(y-18),z+10.5,14,40,.75,'szary',.25,1.2)


def talia(s,k):
    grupa(SRODEK,'Talia i policzek cytadeli '+k)
    def P(p):
        return [(x,s*y) for x,y in p]
    kontur = [(566,34),(1195,34),(1195,354),(1140,354),(1000,269),(665,269),(566,222)]
    plyta(P(kontur), -8, .2, 'pancerz',1.45)
    rzad(566,1000,32,32,190,190,.2,s,[704,888,955])
    rzad(666,1000,190,190,268,268,.2,s,[711,821,889,950])
    rzad(1000,1140,125,125,267,353,.2,s,[1065])
    plytki(P([(990,36),(1093,36),(1139,127),(995,127)]),.2)
    rzad(1140,1194,40,40,349,349,.2,s,[])
    for x in [712,782,963,1022]:
        box(x,232*s,1.6,8,56,2.5,'tytan',.2)
        box(x,232*s,2.95,2,48,.65,'nikiel',.1)
    for j in range(4):
        box(1056+j*5,s*(294+j*3),1.7,2,5,2.1,'rdza',.1)
    # Dwie załamane płyty tworzą skos od przewężenia do pasa pancernego.
    plyta(P([(1080,127),(1182,127),(1210,156),(1210,350),(1142,350),(1080,267)]),
          -4,3.8,'ciemny',.95)
    plytki(P([(1085,138),(1204,138),(1204,327),(1085,190)]),3.8,'szary')
    plytki(P([(1085,194),(1204,331),(1204,346),(1147,346),(1085,265)]),3.8,'szary')
    spoina(P([(1118,238),(1118,282),(1154,324),(1195,324)]),5.45,1.15,'tytan')
    panel(1177,s*187,5.4,40,72,'pancerz',1.35)
    box(1112,s*198,5.7,12,4,1.3,'srebro',.15)


def reaktor(s,k):
    grupa(SRODEK,'Sekcja chłodnic '+k)
    P = lambda p: [(x,y*s) for x,y in p]
    plyta(P([(1209,58),(1327,58),(1385,99),(1385,352),(1209,352)]),-7,1.7,'pancerz',1.4)
    rzad(1211,1383,198,198,350,350,1.7,s,[1242,1301,1355])
    rzad(1211,1383,103,103,198,198,1.7,s,[1286,1320])
    panel(1280,s*107,1.75,145,35,'szary',3)
    # Długi czarny wlot i cztery pionowe łopatki na każdej burcie.
    panel(1274,104*s,3.5,75,134,'tytan',2.2,6)
    box(1274,108*s,5.9,64,117,1.5,'szew',.4,4)
    for i in range(4):
        x = 1249 + i*16.5
        box(x,108*s,8.2,8.5,114,11,'stal',.85,3)
        box(x,108*s,14,7.8,109,1.7,'pancerz',.45,2)
    # Cała pokrywa mieści się na łagodnej połaci, nad przełamaniem przy Y=254.
    for x in [1272,1328]:
        luk(x,210*s,4,51,72,'szary')
        for d in (-1,1):
            box(x+d*16,230*s,8.6,6,9,3,'grafit',.6,1.5)
            box(x+d*16,229*s,10.2,4,6,1.5,'srebro',.34)
    luk(1340,137*s,4,42,37,'pancerz')
    kratka(1353,329*s,4,26,32,5)
    panel(1284,299*s,4,83,62,'pancerz')
    box(1280,317*s,6,61,3,1.5,'stal',.15)
    for i in range(3):
        box(1317+i*6,347*s,3.55,3,5,2.3,'jasny',.18)
    grupa(SRODEK,'Opaska śródokręcia '+k)
    box(1386,188*s,-6,11,326,10,'szew',.6)
    box(1398,207*s,0,20,293,17,'szary',1)
    box(1398,353*s,-49,17,12,110,'tytan',.8)
    box(1398,356*s,-51,14,12,56,'stal',1)
    plyta(P([(1410,18),(1640,18),(1640,354),(1410,354)]),-9,1.4,'ciemny',1)
    for ya,yb,cuts in [(21,106,[1490,1554]),(106,223,[1466,1584]),(223,353,[1455,1532])]:
        rzad(1410,1640,ya,ya,yb,yb,1.4,s,cuts)
    for x in [1442,1585]:
        zacisk(x,354,5,s,119)
    luk(1536,185*s,4,117,85,'szary')
    panel(1515,185*s,7.65,60,72,'szary',1.6,3)
    box(1519,189*s,9.3,7,16,.6,'jasny',0)
    for i in [-1,1]:
        box(1524,(295+i*33)*s,3.7,72,8,4.4,'tytan',.8)
        box(1524,(295+i*33)*s,6.1,66,5,2,'jasny',.4)
    panel(1524,295*s,4,74,55,'pancerz',.8)
    for i in range(2):
        belka((1416,s*(142+18*i),10),(1472,s*(142+18*i),10),5.2,'stal',12)
        for x in (1420,1467):
            box(x,s*(142+18*i),5,7,14,9,'ciemny',.6)
            cyl(x,s*(142+18*i),10,6.2,6,'nikiel',12,'X')
    luk(1452,s*67,4,65,57,'ciemny')
    kratka(1452,s*62,8,56,30,4)
    luk(1514,s*65,4,43,50,'pancerz')
    box(1515,s*351,-26,95,13,10,'grafit',.3)
    for x in (1472,1557):
        box(x,s*357,-31,5,3,2,'bialy',0)


def korytarz():
    grupa(SRODEK,'Grzbiet i szyb reaktora')
    box(1250,0,0,490,124,12,'grafit',1,12)
    box(1291,0,7,183,97,5,'szew',.6,13)
    for y in [-32,32]:
        belka((1196,y,22),(1374,y,22),6,'stal',12)
        belka((1196,y,11),(1374,y,11),3,'rdza',10)
    for x in (1211,1250,1289,1328,1365):
        box(x,0,44,4,93,4.2,'tytan',.75)
        for s in [-1,1]:
            box(x,s*34,25,5,6,40,'stal',.55)
            box(x,s*24,43,6,6,5,'nikiel',.5)
    for s,k in boki:
        def mur(x0,x1,d,f,z0,z1,m):
            wyciagnij([(x0,d*s,1),(x0,f*s,1),(x0,f*s,z0),(x0,d*s,z0)],
                      [(x1,d*s,1),(x1,f*s,1),(x1,f*s,z1),(x1,d*s,z1)],m,.94)
        for a,b,h,g in [(953,1050,76,45),(1050,1149,45,45),(1149,1209,45,27),
                        (1209,1350,27,27),(1350,1407,27,13),(1407,1544,13,13)]:
            mur(a,b,42,91,h,g,'pancerz')
            mur(a+1,b-1,39,50,h+5,g+5,'jasny')
            if a not in (1050,1149):
                mur(a+1,b-1,53,88,h+2,g+2,'szary')
        # Chłodnice podłużne pod osłoną mostka.
        for x in [1043,1085,1126,1166]:
            box(x,91*s,21,36,8,34,'grafit',.5)
            for i in range(3):
                box(x,96*s,11+9*i,32,8,4,'tytan',.35)
            box(x+15,s*101,22,3,4,34,'pancerz',.6)
        for i in range(2):
            belka((1002,(59+i*11)*s,49),(1152,(59+i*11)*s,49),3.1,'stal',10)
    for x,w,z in [(1060,92,55),(1146,76,51),(1195,23,39),(1374,31,34),(1430,76,18),(1507,75,17)]:
        box(x,0,(z+1)/2,w,81,z-1,'pancerz',1.6,6)
        panel(x,0,z,w-4,73,'szary',2.4,7)
    kratka(1106,0,58,98,65,9)
    for i in range(2):
        belka((1073,-18+i*36,64),(1138,-18+i*36,64),6,'tytan',12)
    luk(1448,0,20.2,59,57,'pancerz')
    box(1398,0,25,17,106,13,'ciemny',1)


def dziob(s,k):
    grupa(PRZOD,'Pokład baterii '+k)
    def P(p):
        return [(x,s*y) for x,y in p]
    plyta(P([(1639,1),(2120,1),(2120,231),(1930,267),(1780,267),(1639,354)]),
          -10,-.1,'pancerz',1.25)
    rzad(1640,1780,184,184,353,267,-.1,s,[1687])
    rzad(1780,1930,66,66,266,266,-.1,s,[1815,1884])
    rzad(1930,2120,64,64,267,230,-.1,s,[1982,2013,2069])
    rzad(1640,2120,0,0,65,65,-.1,s,[1688,1830,1852,1952,2028])
    spoina(P([(1653,215),(1653,326),(1750,265),(1700,215)]),1.85)
    for x in [1660,1684,1717]:
        box(x,s*(312-.62*(x-1660)),1.6,4,8,2.4,'rdza',.1)
    # Płaskie ośmioboczne stanowiska obu burt.
    laweta = [(1644,53),(1894,53),(1905,135),(1811,220),(1727,220),(1644,159)]
    plyta(P(laweta),1,7.3,'szew',.9)
    laweta = [(1647,57),(1890,57),(1901,133),(1808,216),(1729,216),(1647,157)]
    plyta(P(laweta),6.5,12,'szary',1.1)
    spoina(P([(1651,85),(1711,85),(1750,56)]),12,1.1)
    for x in (1851,1863,1875):
        box(x,s*84,14,8,16,5,'grafit',.6,2)
        box(x+1,s*84,17,6,12,2.4,'jasny',.45,1.4)
    for x in [1836,1955]:
        y = 266 - max(0,x-1930)*.19
        box(x,s*(y-24),4,36,65,13,'tytan',1,5)
        box(x,s*(y-24),8,30,60,8,'szary',.9,3)
        box(x,s*(y+4),-12,31,16,36,'ciemny',1.3,1)
        box(x,s*(y+11),-12,24,4,33,'pancerz',.6)
    panel(1895,236*s,1.8,78,59,'jasny',6.5,4)
    kratka(2053,213*s,2.1,50,36,8)
    panel(2002,149*s,2,63,73,'szary')
    spoina(P([(1904,58),(1968,58),(2020,117),(2020,153),(1954,234)]),4,1.35)
    panel(2090,137*s,2.1,48,69,'pancerz',.9,4)
    for i in [0,1]:
        box(2092+i*6,s*110,3.15,3.4,6,.77,'jasny',.06)
    grupa(PRZOD,'Grodź poprzeczna '+k)
    box(2164,s*116,-.4,78,230,18,'tytan',1.5)
    box(2164,s*116,8.5,66,228,5,'szary',.85)
    for x in [2124,2204]:
        box(x,s*117,3,13,236,16,'stal',1.1)
        box(x,s*117,12,8,233,6,'jasny',.85)
        box(x,s*233,-46,16,14,119,'pancerz',1)
        box(x,s*238,-46,9,7,93,'tytan',.75)
        for h in [-28,-74]:
            box(x,s*243,h,7,4,6,'nikiel')
    luk(2164,s*172,11,54,76,'pancerz')
    box(2164,s*229,-16,61,19,43,'grafit',1.7)
    box(2164,s*236,-16,48,12,35,'pancerz',2)
    grupa(PRZOD,'Falochron dziobowy '+k)
    plyta(P([(2209,0),(2390,0),(2390,189),(2209,231)]),-10,-.4,'ciemny',1.1)
    rzad(2209,2390,.5,.5,83,83,-.4,s,[2266,2339])
    rzad(2209,2390,83,83,230,189,-.4,s,[2250,2312,2355])
    spoina(P([(2221,206),(2260,206),(2383,61)]),2.1,2.2,'tytan')
    box(2226,s*209,2,24,7,4.5,'tytan',.36)
    for x in [2219,2226,2233]:
        box(x,s*209,4.75,4,4,1.2,'bialy',.15)


def osa():
    grupa(PRZOD,'Magistrala ogniowa')
    box(1586,0,4,115,117,15,'tytan',1.4,13)
    for s,k in boki:
        ob = [(1544,55*s),(1643,55*s),(1643,104*s),(1575,104*s),(1544,78*s)]
        plyta(ob,1,16,'szary',1.4)
        for x in (1586,1608):
            box(x,75*s,16.3,17,12,1,'grafit',.4,4)
        kratka(1622,89*s,16,21,14,4)
    luk(1589,0,12,67,77,'pancerz')
    box(1867,0,2.4,436,108,8.5,'grafit',1,8)
    for s,_ in boki:
        belka((1644,s*49,9),(2127,s*49,9),3.7,'tytan',12)
        for x in (1664,1713,1849,1912,1960,2019,2053):
            box(x,s*49,9,6,11,12,'pancerz',.9)
    for x,w in [(1682,71),(1782,122),(1873,52),(1923,43),(1975,56),(2037,60),(2093,46)]:
        box(x,0,3,w,85,8,'szary',1,5)
        if x!=1782:
            panel(x,0,7,w-4,75,'pancerz',2,5)
    kratka(1869,0,9,39,66,7)
    for x in [2051,2085]:
        kratka(x,0,10,26,63,4)
    box(2301,0,2,171,94,5,'pancerz',.8,4)
    panel(2301,0,4.8,109,75,'szary',1.7,5)
    for x in (2245,2358):
        box(x,0,7,6,90,7,'tytan',.5)
    cyl(2320,0,7.2,15,3,'stal',20)
    cyl(2320,0,10.2,10,6,'pancerz',20,r2=7)


def zbuduj():
    from gondole import skrzydlo
    burty()
    korytarz()
    for s,k in boki:
        talia(s,k)
        reaktor(s,k)
        dziob(s,k)
        skrzydlo(s,k)
    osa()
